"""Seed-VC on a graphics card of AMD or Intel (Windows, DirectX 12), used by seedvc_worker.py when there is no CUDA.

The two slow parts of Seed-VC are the diffusion model (runs once per step) and the vocoder BigVGAN (makes the sound). Both are
converted once to ONNX on this PC (from the installed models, nothing is downloaded) and then run through ONNX Runtime with
DirectML. Everything else stays on the processor.

It must never make things worse: the first start compares the card with the processor, for the result and for the time. A card
that computes something else, is slower or stops with an error is not used, and the song goes on with the processor.
"""
from __future__ import annotations

import gc
import json
import os
import time

VERSION = 1                     # a new way to convert: the files are made again
PIECE, EDGE = 192, 16           # the vocoder works in pieces of 192 frames (2.2 s), 16 of them overlap at each end: little memory
BUCKET = 256                    # the diffusion model is prepared for a fixed length (faster on the card), in steps of 256 frames


def provider():
    """the DirectML provider of ONNX Runtime with its options, or None (AMS_SEEDVC_ORT=CPU: for the tests)"""
    if os.environ.get("AMS_SEEDVC_ORT") == "off":
        return None
    try:
        import onnxruntime as ort
    except Exception:  # noqa: BLE001 - not installed
        return None
    if os.environ.get("AMS_SEEDVC_ORT") == "CPU":
        return "CPUExecutionProvider"
    if "DmlExecutionProvider" not in ort.get_available_providers():
        return None
    return ("DmlExecutionProvider", {"device_id": int(os.environ.get("AMS_DML_DEVICE", "0"))})


def session(path: str, prov, length: int | None = None):
    import onnxruntime as ort
    o = ort.SessionOptions()
    o.log_severity_level = 3
    o.enable_mem_pattern = False                        # DirectML needs both of these
    o.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
    if length:
        o.add_free_dimension_override_by_name("T", length)
    s = ort.InferenceSession(path, o, providers=[prov, "CPUExecutionProvider"] if prov != "CPUExecutionProvider" else [prov])
    want = prov[0] if isinstance(prov, tuple) else prov
    if want not in s.get_providers():
        raise RuntimeError("ONNX Runtime did not take the graphics card")
    s.disable_fallback()
    return s


# ── the conversion ──────────────────────────────────────────────────────────────────────────────────────────────

def _export(model, args, path: str, **kw) -> None:
    import inspect
    import torch
    if "dynamo" in inspect.signature(torch.onnx.export).parameters:
        kw["dynamo"] = False
    tmp = path + ".part"
    with torch.no_grad():
        torch.onnx.export(model, args, tmp, opset_version=17, do_constant_folding=True, **kw)
    os.replace(tmp, path)


def export_diffusion(est, path: str) -> None:
    """The model for a length of T frames of which the first x_lens count: its own mask is only as long as x_lens, here it covers
    the whole length (a song piece is filled up to the prepared length)."""
    import sys
    import torch
    code = sys.modules[type(est).__module__]
    mask, extra = code.sequence_mask, int(est.time_as_token) + int(est.style_as_token)

    class Whole(torch.nn.Module):
        def __init__(self):
            super().__init__()
            self.est = est

        def forward(self, x, prompt_x, x_lens, t, style, mu):
            code.sequence_mask = lambda n, m=None: torch.arange(x.shape[2] + extra)[None] < n[:, None]
            return self.est(x, prompt_x, x_lens, t, style, mu)
    flags = est.time_as_token, est.style_as_token
    est.time_as_token, est.style_as_token = int(flags[0]), int(flags[1])        # the converter cannot add True to a length
    try:
        n, mel, width, style = 64, est.in_channels, est.cond_projection.in_features, _style_size(est)
        _export(Whole().eval(), (torch.randn(2, mel, n), torch.randn(2, mel, n), torch.tensor([n]), torch.full((2,), 0.3), torch.randn(2, style),
                      torch.randn(2, n, width)), path,
                input_names=["x", "prompt_x", "x_lens", "t", "style", "mu"], output_names=["v"],
                dynamic_axes={"x": {2: "T"}, "prompt_x": {2: "T"}, "mu": {1: "T"}, "v": {2: "T"}})
    finally:
        est.time_as_token, est.style_as_token = flags
        code.sequence_mask = mask


def _style_size(est) -> int:
    """the size of the speaker vector: what the merging layer takes besides the hidden and the two mel inputs"""
    if est.style_as_token:
        return est.style_in.in_features
    return est.cond_x_merge_linear.in_features - est.cond_projection.out_features - 2 * est.in_channels


def export_vocoder(voc, path: str) -> None:
    """BigVGAN for PIECE frames. Its filters take the number of channels from the sound, which the converter only accepts as a
    fixed number: they are replaced for the conversion."""
    import torch
    import torch.nn.functional as F
    old = {}

    def low(self, x):
        c = int(x.shape[1])
        if self.padding:
            x = F.pad(x, (self.pad_left, self.pad_right), mode=self.padding_mode)
        return F.conv1d(x, self.filter.detach().repeat(c, 1, 1), stride=self.stride, groups=c)

    def up(self, x):
        c = int(x.shape[1])
        x = F.pad(x, (self.pad, self.pad), mode="replicate")
        x = self.ratio * F.conv_transpose1d(x, self.filter.detach().repeat(c, 1, 1), stride=self.stride, groups=c)
        return x[..., self.pad_left:-self.pad_right]

    for m in voc.modules():
        t = type(m)
        if t.__name__ in ("LowPassFilter1d", "UpSample1d") and t not in old:
            old[t] = t.forward
            t.forward = low if t.__name__ == "LowPassFilter1d" else up
    try:
        _export(voc, (torch.randn(1, voc.h.num_mels, PIECE),), path, input_names=["mel"], output_names=["wave"])
    finally:
        for t, f in old.items():
            t.forward = f


# ── the two models, called like the PyTorch ones ────────────────────────────────────────────────────────────────

class Diffusion:
    """in the place of cfm.estimator; `slow` is the PyTorch model, used as soon as the card fails"""

    def __init__(self, path: str, prov, slow, note=lambda t: None):
        self.path, self.prov, self.slow, self.note = path, prov, slow, note
        self.sess, self.length = None, 0

    def run(self, x, prompt_x, x_lens, t, style, mu):
        import numpy as np
        import torch
        n = x.size(2)
        if not (self.sess and self.length / 2 < n <= self.length):      # a similar length uses the prepared one
            self.sess = None
            gc.collect()
            self.length = -(-n // BUCKET) * BUCKET
            self.sess = session(self.path, self.prov, self.length)
        pad = self.length - n

        def fit(a, axis: int):
            a = a.detach().float().cpu().numpy()
            return np.pad(a, [(0, pad if i == axis else 0) for i in range(a.ndim)]) if pad else a
        feed = {"x": fit(x, 2), "prompt_x": fit(prompt_x, 2), "x_lens": x_lens.detach().cpu().numpy().astype(np.int64),
                "t": t.detach().float().cpu().numpy(), "style": style.detach().float().cpu().numpy(), "mu": fit(mu, 1)}
        out = self.sess.run(None, feed)[0][:, :, :n]
        if not np.isfinite(out).all():
            raise RuntimeError("the graphics card computed no usable numbers")
        return torch.from_numpy(out.copy()).to(x.dtype)

    def __call__(self, x, prompt_x, x_lens, t, style, mu, *rest):
        if self.prov is not None:
            try:
                return self.run(x, prompt_x, x_lens, t, style, mu)
            except Exception as e:  # noqa: BLE001 - out of memory, driver reset ...: the song goes on with the processor
                self.prov = self.sess = None
                self.note(f"the graphics card stopped ({type(e).__name__}: {str(e)[:200]}), the processor goes on")
        return self.slow(x, prompt_x, x_lens, t, style, mu, *rest)


def pieces(n: int) -> list[tuple[int, int, int]]:
    """(where the piece starts, from, to: what is taken of it) for n >= PIECE frames. The sound of a frame depends on the 16 frames
    around it: only the real start and end of the song are taken up to the edge of a piece, the result is the same as in one go"""
    out, done = [], 0
    while done < n:
        a = min(max(0, done - EDGE), n - PIECE)
        end = n if a + PIECE >= n else a + PIECE - EDGE
        out.append((a, done, end))
        done = end
    return out


class Vocoder:
    """in the place of BigVGAN: pieces of a fixed length, joined without their edges"""

    def __init__(self, path: str, prov, slow, note=lambda t: None):
        self.path, self.prov, self.slow, self.note = path, prov, slow, note
        self.sess, self.hop = None, slow.h.hop_size

    def run(self, mel):
        import numpy as np
        import torch
        if self.sess is None:
            self.sess = session(self.path, self.prov)
        x = mel.detach().float().cpu().numpy()
        n, hop = x.shape[2], self.hop
        if n < PIECE:                                                    # silence behind a very short sound
            x = np.pad(x, ((0, 0), (0, 0), (0, PIECE - n)), constant_values=float(np.log(1e-5)))
        out = np.zeros(x.shape[2] * hop, np.float32)
        for a, start, end in pieces(x.shape[2]):
            y = self.sess.run(None, {"mel": x[:, :, a:a + PIECE]})[0].reshape(-1)
            out[start * hop:end * hop] = y[(start - a) * hop:(end - a) * hop]
        out = out[:n * hop]
        if not np.isfinite(out).all():
            raise RuntimeError("the graphics card computed no usable sound")
        return torch.from_numpy(out)[None, None]

    def __call__(self, mel):
        if self.prov is not None:
            try:
                return self.run(mel)
            except Exception as e:  # noqa: BLE001
                self.prov = self.sess = None
                self.note(f"the graphics card stopped ({type(e).__name__}: {str(e)[:200]}), the processor makes the sound")
        return self.slow(mel)


# ── switched on by the worker ───────────────────────────────────────────────────────────────────────────────────

def _timed(f, *a):
    t = time.perf_counter()
    y = f(*a)
    return y, time.perf_counter() - t


def faster(name: str, fast, slow, args, note, limit: float) -> bool:
    """does the card compute the same as the processor, and quicker? (the first run prepares the card and does not count)"""
    try:
        fast.run(*args)
        a, ta = _timed(fast.run, *args)
        b, tb = _timed(slow, *args)
        a, b = a.reshape(-1).float(), b.detach().reshape(-1).float()
        off = float(((a - b) ** 2).mean().sqrt() / ((b ** 2).mean().sqrt() + 1e-9))
        note(f"{name}: graphics card {ta:.2f} s, processor {tb:.2f} s, difference {off:.4f}")
        return off < limit and ta < 0.8 * tb
    except Exception as e:  # noqa: BLE001
        note(f"{name}: the graphics card cannot be used ({type(e).__name__}: {str(e)[:300]})")
        return False


def _check_input(est, n: int = BUCKET):
    import torch
    g = torch.Generator().manual_seed(1)
    r = lambda *s: torch.randn(*s, generator=g)                          # noqa: E731
    return (r(2, est.in_channels, n), r(2, est.in_channels, n), torch.tensor([n]), torch.full((2,), 0.3), r(2, _style_size(est)),
            r(2, n, est.cond_projection.in_features))


def switch_on(est, voc, folder: str, note=lambda t: None, always: bool = False):
    """(estimator, vocoder) to use: on the graphics card where it is right and quicker, else the given ones.
    The verdict is kept, so that a card that cannot do it is not tried at every start."""
    prov = provider()
    if prov is None:
        return est, voc
    import torch
    os.makedirs(folder, exist_ok=True)
    dit, bvg, verdict = (os.path.join(folder, f) for f in (f"diffusion-{VERSION}.onnx", f"vocoder-{VERSION}.onnx", "verdict.json"))
    import onnxruntime as ort
    stamp = [VERSION, ort.__version__, str(prov)]
    try:
        old = json.load(open(verdict, encoding="utf-8"))
        known = old if old.get("stamp") == stamp else None
    except Exception:  # noqa: BLE001 - not tried yet
        known = None
    ok = dict(known or {})
    try:
        if known and not known.get("done"):                 # the program ended while the card was tried (driver crash?)
            if known.get("tries", 0) >= 2:
                note("the graphics card is not used: the program stopped twice while it was tried")
                return est, voc
            known = None
        if not known:
            note("preparing the voice exchange for the graphics card (once, a few minutes)")
            if not os.path.exists(dit):
                export_diffusion(est, dit)
            if not os.path.exists(bvg):
                export_vocoder(voc, bvg)
            with open(verdict, "w", encoding="utf-8") as f:
                json.dump({"stamp": stamp, "tries": ok.get("tries", 0) + 1}, f)
            with torch.inference_mode():
                a = Diffusion(dit, prov, est, note)
                ok["diffusion"] = faster("diffusion", a, est, _check_input(est), note, 0.02) or always
                a.sess = None
                mel = torch.randn(1, voc.h.num_mels, PIECE + 40, generator=torch.Generator().manual_seed(2)) - 5
                b = Vocoder(bvg, prov, voc, note)
                ok["vocoder"] = faster("vocoder", b, voc, (mel,), note, 0.02) or always
                b.sess = None
            ok.update(stamp=stamp, done=True)
            with open(verdict, "w", encoding="utf-8") as f:
                json.dump(ok, f)
    except Exception as e:  # noqa: BLE001 - conversion failed: the processor does it, as before
        note(f"the graphics card is not used ({type(e).__name__}: {str(e)[:300]})")
        return est, voc
    note("graphics card: diffusion " + ("yes" if ok.get("diffusion") else "no") + ", vocoder " + ("yes" if ok.get("vocoder") else "no"))
    return (Diffusion(dit, prov, est, note) if ok.get("diffusion") else est), (Vocoder(bvg, prov, voc, note) if ok.get("vocoder") else voc)
