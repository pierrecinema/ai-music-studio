"""Seed-VC on a graphics card without CUDA (AMD, Intel, also older ones), used by seedvc_worker.py.

The two slow parts of Seed-VC are the diffusion model (runs once per step) and the vocoder BigVGAN (makes the sound). Both are
converted once to ONNX on this PC (from the installed models) and then run through ONNX Runtime. Everything else stays on the
processor. There are two ways to the card, each with its own ONNX Runtime in a folder of its own (they cannot share one):
  directml   DirectX 12 (Windows)
  vulkan     Vulkan, through the WebGPU provider (Windows and Linux)

It must never make things worse: each way is tried once in a process of its own (a driver that crashes takes nothing with it) and
compared with the processor, for the result and for the time at the length of a real piece of a song. The quickest right one is
used. A card that computes something else, is slower or stops with an error is not used, and the song goes on with the processor.
"""
from __future__ import annotations

import gc
import glob
import json
import os
import subprocess
import sys
import time

PARTS_OF = {"diffusion": 10, "vocoder": 6}
TOO_LONG = 0.8                  # seconds for one part: Windows resets the graphics driver after 2
VERSION = 1                     # a new way to convert: the files are made again
PIECE, EDGE = 192, 16           # the vocoder works in pieces of 192 frames (2.2 s), 16 of them overlap at each end: little memory
LONG = 2560                     # the length of a full piece of a song (30 s): the times are compared for this
BUCKET = 256                    # the diffusion model is prepared for a fixed length (faster on the card), in steps of 256 frames


PARTS = {                       # what each way needs: fetched by the app itself, once (PyPI), without touching the other packages
    "tools": ["onnx==1.17.0", "protobuf==4.25.8"],
    "directml": ["onnxruntime-directml==1.23.0"],
    "vulkan": ["onnxruntime==1.32.0", "onnxruntime-ep-webgpu==0.6.0"],
}
HIDDEN = getattr(subprocess, "CREATE_NO_WINDOW", 0)       # no black window on Windows
TRY_SECONDS = 150               # a way that needs longer only to be tried is no help; what it finished by then counts
CLEAR = 1.5                     # this many times quicker than the processor: the other way is not tried at all (Vulkan has crashed a
                                # graphics driver, Radeon R9 290)
NAMES = {"directml": "DirectX 12", "vulkan": "Vulkan", "cpu": "test on the processor"}


def ways() -> list[str]:
    """the ways to a graphics card on this computer (AMS_SEEDVC_ORT: off, or only one of them; CPU: for the tests)"""
    only = os.environ.get("AMS_SEEDVC_ORT", "").lower()
    if only == "off":
        return []
    if only == "cpu":
        return ["cpu"]
    out = []
    if sys.platform == "win32":
        out.append("directml")
    if sys.version_info >= (3, 11) and (sys.platform == "win32" or (sys.platform == "linux" and glob.glob("/dev/dri/renderD*"))):
        out.append("vulkan")
    return [w for w in out if only in ("", w)]


def installed(way: str) -> bool:
    """is it in the Python environment already? (1.0.162 to 1.0.164 installed DirectML there)"""
    try:
        from importlib.metadata import version
        return way == "directml" and bool(version("onnxruntime-directml"))
    except Exception:  # noqa: BLE001
        return False


def fetch(folder: str, note=lambda t: None, want: list[str] | None = None) -> list[str]:
    """Gets what is missing of `want` (default: all for this computer); what is ready. Without internet: tried again another day."""
    ready, want = [], (["tools", *ways()] if want is None else want)
    if want == ["tools"] or "cpu" in want:
        return [w for w in want if w == "cpu"]
    os.makedirs(folder, exist_ok=True)
    told = False
    for part in want:
        there, mark, failed = os.path.join(folder, part), os.path.join(folder, part + ".txt"), os.path.join(folder, part + ".failed")
        stamp = " ".join(PARTS[part])
        try:
            ok = open(mark, encoding="utf-8").read() == stamp and os.path.isdir(there)
        except OSError:
            ok = False
        ok = ok or installed(part)
        if not ok and os.path.exists(failed) and time.time() - os.path.getmtime(failed) < 20 * 3600:
            continue
        if not ok:
            if not told:
                note("preparing the voice exchange for the graphics card: getting its parts (once, up to 100 MB)")
                told = True
            import shutil
            tmp = there + ".part"
            shutil.rmtree(tmp, ignore_errors=True)
            try:                                    # stdout belongs to the worker's answers
                r = subprocess.run([sys.executable, "-m", "pip", "install", "--no-deps", "--only-binary=:all:", "--disable-pip-version-check",
                                    "--target", tmp, *PARTS[part]], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                                   timeout=300, creationflags=HIDDEN)
                if r.returncode:
                    raise RuntimeError((r.stdout or "").strip()[-300:])
                shutil.rmtree(there, ignore_errors=True)
                os.replace(tmp, there)
                with open(mark, "w", encoding="utf-8") as f:
                    f.write(stamp)
                ok = True
            except Exception as e:  # noqa: BLE001 - no internet, no such package: the processor does it
                note(f"{part} could not be fetched ({type(e).__name__}: {str(e)[-300:]})")
                with open(failed, "w", encoding="utf-8") as f:
                    f.write(str(e))
        if ok:
            ready.append(part)
    return ready


def use(way: str, folder: str):
    """loads the ONNX Runtime of this way (only one per process); what session() needs to know"""
    if way == "cpu":
        return "CPUExecutionProvider"
    if os.path.isdir(os.path.join(folder, way)):
        sys.path.insert(0, os.path.join(folder, way))
    import onnxruntime as ort
    if way == "directml":
        if "DmlExecutionProvider" not in ort.get_available_providers():
            raise RuntimeError("DirectML is not there")
        return ("DmlExecutionProvider", {"device_id": int(os.environ.get("AMS_DML_DEVICE", "0"))})
    if "WebGpuExecutionProvider" not in ort.get_available_providers():      # a provider in a library of its own
        import onnxruntime_ep_webgpu as plugin
        ort.register_execution_provider_library("webgpu", plugin.get_library_path())
        if not any(d.ep_name == "WebGpuExecutionProvider" for d in ort.get_ep_devices()):
            raise RuntimeError("no graphics card for Vulkan was found")
    return ("WebGpuExecutionProvider", {"dawnBackendType": "Vulkan"})


def session(path: str, prov, feed: dict | None = None):
    """`feed`: what it will be given, so that every length is known beforehand (much faster on the card)"""
    import onnxruntime as ort
    o = ort.SessionOptions()
    o.log_severity_level = 3
    o.enable_mem_pattern = False                        # DirectML needs both of these
    o.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
    if feed:
        import re
        length = feed["x"].shape[2] if "x" in feed else 0
        if length:
            o.add_free_dimension_override_by_name("T", length)
        p = int(re.search(r"\.(\d+)\.onnx$", path)[1])
        for a, name in enumerate(json.load(open(path[:-5] + ".json", encoding="utf-8"))):
            for d, n in enumerate(feed[name].shape):
                o.add_free_dimension_override_by_name(f"p{p}_{a}_{d}", n)
    name = prov[0] if isinstance(prov, tuple) else prov
    if name in ort.get_available_providers():
        s = ort.InferenceSession(path, o, providers=[prov, "CPUExecutionProvider"] if name != "CPUExecutionProvider" else [prov])
    else:
        o.add_provider_for_devices([next(d for d in ort.get_ep_devices() if d.ep_name == name)], prov[1])
        s = ort.InferenceSession(path, sess_options=o)
    if name not in s.get_providers():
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


# ── cut into parts ──────────────────────────────────────────────────────────────────────────────────────────────
# Windows resets the graphics driver when one piece of work keeps the card busy for more than 2 seconds, and a whole pass of the
# diffusion model takes that long on an old card. The models are therefore cut into parts that run one after the other.

CHEAP = {"Constant", "Shape", "Gather", "Unsqueeze", "Squeeze", "Concat", "Slice", "Cast", "Identity", "ConstantOfShape", "Range", "Add", "Sub",
         "Mul", "Div", "Mod", "Reshape", "Equal", "Where", "Expand", "Transpose", "Tile"}


def split(path: str, count: int, sizes: dict[str, int]) -> None:
    """`path` (x.onnx) cut into `count` parts of about the same work: x.0.onnx, x.1.onnx ... The result is the same to the bit.
    `sizes`: an example length for the free dimensions, only to estimate the work."""
    import onnx
    from onnx import helper, shape_inference
    model = onnx.load(path)
    g = model.graph
    example = onnx.ModelProto()
    example.CopyFrom(model)
    for i in example.graph.input:
        for d in i.type.tensor_type.shape.dim:
            if d.dim_param in sizes:
                d.dim_value = sizes[d.dim_param]
    shapes, types = {}, {}
    for v in [*(e := shape_inference.infer_shapes(example, data_prop=True).graph).value_info, *e.input, *e.output]:
        t = v.type.tensor_type
        types[v.name] = t.elem_type
        if t.HasField("shape"):
            shapes[v.name] = [d.dim_value for d in t.shape.dim]
    init = {i.name: i for i in g.initializer}
    for i in g.initializer:
        shapes[i.name], types[i.name] = list(i.dims), i.data_type
    inputs = {i.name: i for i in g.input if i.name not in init}
    made = {o: k for k, n in enumerate(g.node) for o in n.output}

    def size(name: str) -> int:
        n = 1
        for d in shapes.get(name, [0]):
            n *= max(d, 1)
        return n

    def work(n) -> float:
        if n.op_type in ("Conv", "ConvTranspose"):
            w = shapes.get(n.input[1], [1, 1, 1])
            return float(size(n.output[0] if n.op_type == "Conv" else n.input[0]) * size(n.input[1]) / max(1, w[0]))
        if n.op_type in ("MatMul", "Gemm"):
            return float(size(n.output[0]) * (shapes.get(n.input[0]) or [1])[-1])
        return 4.0 * size(n.output[0]) if n.op_type not in CHEAP and n.output else 0.0

    # what depends on constants only, and small whole numbers (lengths): computed again in each part that needs it
    fixed: set[str] = set(init)
    again = set()
    for k, n in enumerate(g.node):
        if n.op_type in CHEAP:
            if all(i in fixed or not i for i in n.input):
                fixed.update(n.output)
                again.add(k)
            elif n.op_type == "Shape" or all(types.get(o) in (6, 7, 9) and size(o) <= 16 for o in n.output):
                again.add(k)
    total = sum(work(n) for n in g.node)
    part, done, sum_ = [], 0, 0.0
    for n in g.node:
        w = work(n)
        if sum_ + w / 2 > total * (done + 1) / count and done < count - 1:
            done += 1
        sum_ += w
        part.append(done)
    groups = [[k for k in range(len(g.node)) if part[k] == p and k not in again] for p in range(count)]
    needs = []                                              # per part: (its nodes in order, what comes from outside)
    for nodes in groups:
        own, outside, todo = set(nodes), [], [i for k in nodes for i in g.node[k].input]
        while todo:
            t = todo.pop()
            if not t or t in init or t in outside or made.get(t) in own:
                continue
            if t in made and made[t] in again:
                own.add(made[t])
                todo.extend(g.node[made[t]].input)
            else:
                outside.append(t)
        needs.append((sorted(own), sorted(outside)))
    ends = [o.name for o in g.output]
    for p, (nodes, outside) in enumerate(needs):
        mine = {o for k in groups[p] for o in g.node[k].output}
        out = [t for t in sorted(mine) if t in ends or any(t in later for _, later in needs[p + 1:])]
        used = {i for k in nodes for i in g.node[k].input}
        ins = []
        for a, t in enumerate(outside):
            if t in inputs:
                ins.append(inputs[t])
            else:                                           # every length gets a name: session() fills in the real ones
                ins.append(helper.make_tensor_value_info(t, types[t], [f"p{p}_{a}_{d}" for d in range(len(shapes[t]))]))
        outs = [next(o for o in g.output if o.name == t) if t in ends else helper.make_tensor_value_info(t, types[t], None) for t in out]
        small = helper.make_model(helper.make_graph([g.node[k] for k in nodes], f"part{p}", ins, outs, [init[i] for i in init if i in used]),
                                  opset_imports=model.opset_import, ir_version=model.ir_version)
        onnx.save(small, f"{path[:-5]}.{p}.onnx.part")
        with open(f"{path[:-5]}.{p}.json", "w", encoding="utf-8") as f:
            json.dump(outside, f)
    for p in range(count):
        os.replace(f"{path[:-5]}.{p}.onnx.part", f"{path[:-5]}.{p}.onnx")


class Parts:
    """the parts of a model, run one after the other like one session; `slowest`: the seconds of the longest part of the last run"""

    def __init__(self, path: str, prov):
        self.files = [f"{path[:-5]}.{p}.onnx" for p in range(PARTS_OF[os.path.basename(path).split("-")[0]])]
        self.prov, self.sess, self.slowest = prov, [None] * len(self.files), 0.0

    def run(self, _, feed: dict) -> list:
        have, self.slowest = dict(feed), 0.0
        for p, f in enumerate(self.files):
            if self.sess[p] is None:
                self.sess[p] = session(f, self.prov, have)
            s = self.sess[p]
            t = time.perf_counter()
            got = s.run(None, {i.name: have[i.name] for i in s.get_inputs()})
            self.slowest = max(self.slowest, time.perf_counter() - t)
            have.update(zip([o.name for o in s.get_outputs()], got))
        return got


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
            self.sess = Parts(self.path, self.prov)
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
            self.sess = Parts(self.path, self.prov)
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


# ── trying the card ─────────────────────────────────────────────────────────────────────────────────────────────

INPUTS = ("x", "prompt_x", "x_lens", "t", "style", "mu")


def probe(way: str, parts: str, dit: str, bvg: str, check: str, out: str) -> None:
    """One way to the card, in a process of its own: what it computes and how long it takes. The first run of each prepares the
    card and does not count. Written after each part, so that a crash in the second one does not lose the first."""
    import numpy as np
    c = dict(np.load(check))
    res: dict = {}

    def keep(**kw) -> None:
        res.update(kw)
        np.savez(out + ".part.npz", **res)
        os.replace(out + ".part.npz", out)

    def twice(s, feed):
        s.run(None, feed)
        t = time.perf_counter()
        y = s.run(None, feed)[0]
        return y, time.perf_counter() - t
    keep(started=1)
    try:
        prov = use(way, parts)
    except Exception as e:  # noqa: BLE001
        return keep(dit_error=f"{type(e).__name__}: {str(e)[:300]}", voc_error="")
    try:
        s = session(dit, prov, c["x"].shape[2])
        y, t = twice(s, {k: c[k] for k in INPUTS})
        keep(dit=y, dit_short=t)
        if t < float(c["cpu_dit"]):                     # hopeless otherwise: do not keep the owner waiting for the long one
            s = None
            gc.collect()
            s = session(dit, prov, LONG)
            y, t = twice(s, {k: c["long_" + k] for k in INPUTS})
            keep(dit_long=y, dit_time=t)
        s = None
        gc.collect()
    except Exception as e:  # noqa: BLE001
        keep(dit_error=f"{type(e).__name__}: {str(e)[:300]}")
    try:
        y, t = twice(session(bvg, prov), {"mel": c["mel"]})
        keep(voc=y, voc_time=t)
    except Exception as e:  # noqa: BLE001
        keep(voc_error=f"{type(e).__name__}: {str(e)[:300]}")


def judge(way: str, r: dict, c: dict, note=lambda t: None) -> dict:
    """right and quicker? and how long a piece of 30 s takes with it (25 steps; what the card does not do, the processor does)"""
    import numpy as np
    cpu_dit, cpu_voc = float(c["cpu_long"]), float(c["cpu_voc"])
    ok, name = {}, NAMES[way]

    def differs(got, right) -> float:
        a, b = np.asarray(got, np.float64).reshape(-1), np.asarray(right, np.float64).reshape(-1)
        return float(np.sqrt(((a - b) ** 2).mean()) / (np.sqrt((b ** 2).mean()) + 1e-9)) if a.shape == b.shape and np.isfinite(a).all() else 9.0
    for key, label, cpu in (("dit", "diffusion", cpu_dit), ("voc", "vocoder", cpu_voc)):
        ok[label] = False
        if f"{key}_error" in r:
            note(f"{name}, {label}: cannot be used ({r[f'{key}_error']})")
            continue
        if key not in r:
            note(f"{name}, {label}: the program stopped (graphics driver?)")
            continue
        off = differs(r[key], c[f"out_{key}"])
        if key == "dit" and "dit_long" in r:            # right for a short piece is not enough: a song has long ones
            off = max(off, differs(r["dit_long"], c["out_long"]))
        t = float(r[f"{key}_time"]) if f"{key}_time" in r else None
        note(f"{name}, {label}: " + (f"{t:.2f} s" if t is not None else "too slow or stopped") + f", processor {cpu:.2f} s, difference {off:.4f}")
        ok[label] = off < 0.02 and t is not None and t < 0.8 * cpu
    cost = 25 * (float(r["dit_time"]) if ok["diffusion"] else cpu_dit) + 13 * (float(r["voc_time"]) if ok["vocoder"] else cpu_voc)
    return {"way": way, **ok, "cost": round(cost, 1), "processor": round(25 * cpu_dit + 13 * cpu_voc, 1)}


def _check_input(est, n: int = BUCKET):
    import torch
    g = torch.Generator().manual_seed(1)
    r = lambda *s: torch.randn(*s, generator=g)                          # noqa: E731
    return (r(2, est.in_channels, n), r(2, est.in_channels, n), torch.tensor([n]), torch.full((2,), 0.3), r(2, _style_size(est)),
            r(2, n, est.cond_projection.in_features))


def _timed(f, *a):
    t = time.perf_counter()
    y = f(*a)
    return y, time.perf_counter() - t


def compare(est, voc, folder: str, parts: str, dit: str, bvg: str, ready: list[str], note) -> dict:
    """Tries the ways that are there, one after the other, until one is clearly quicker than the processor: the best one. `ready`
    may be a generator: a way is only fetched when it is its turn."""
    import numpy as np
    import torch
    with torch.inference_mode():
        args = _check_input(est)
        mel = torch.randn(1, voc.h.num_mels, PIECE, generator=torch.Generator().manual_seed(2)) - 5
        y, t = _timed(est, *args)
        w, tv = _timed(voc, mel)
        full = _check_input(est, LONG)
        z, tl = _timed(est, *full)
    c = {k: v.numpy() for k, v in zip(INPUTS, args)}
    c.update({"long_" + k: v.numpy() for k, v in zip(INPUTS, full)}, out_long=z.float().numpy(), cpu_long=np.float64(tl))
    c.update(mel=mel.numpy(), out_dit=y.float().numpy(), out_voc=w.float().numpy(), cpu_dit=np.float64(t), cpu_voc=np.float64(tv))
    check = os.path.join(folder, "check.npz")
    np.savez(check, **c)
    found = []
    for way in ready:
        # a try that never came to its end (driver crash, PC restarted, program closed): not again and again
        begun = os.path.join(folder, f"trying-{way}.txt")
        before = os.path.getsize(begun) if os.path.exists(begun) else 0
        if before >= (1 if way == "vulkan" else 2):
            note(f"{NAMES[way]}: left out, the last try did not come to its end (driver crash?)")
            found.append({"way": way, "diffusion": False, "vocoder": False, "cost": 0, "processor": 0})
            continue
        with open(begun, "a", encoding="utf-8") as f:
            f.write("x")
        note(f"preparing the voice exchange for the graphics card: trying {NAMES[way]} (at most {TRY_SECONDS // 60 + 1} minutes)")
        out = os.path.join(folder, f"probe-{way}.npz")
        if os.path.exists(out):
            os.remove(out)
        try:
            subprocess.run([sys.executable, "-X", "utf8", os.path.abspath(__file__), "probe", way, parts, dit, bvg, check, out],
                           stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, timeout=TRY_SECONDS, creationflags=HIDDEN)
        except subprocess.TimeoutExpired:
            note(f"{NAMES[way]}: stopped after {TRY_SECONDS} seconds")
        try:
            r = dict(np.load(out))
        except Exception:  # noqa: BLE001 - it did not even start
            r = {}
        found.append(judge(way, r, c, note))
        os.remove(begun)
        for f in (out, out + ".part.npz"):
            if os.path.exists(f):
                os.remove(f)
        if found[-1]["diffusion"] and found[-1]["cost"] * CLEAR < found[-1]["processor"]:
            break
    os.remove(check)
    good = [f for f in found if f["diffusion"] or f["vocoder"]]
    best = min(good, key=lambda f: f["cost"]) if good else {"way": "", "diffusion": False, "vocoder": False}
    return {**best, "tried": [f["way"] for f in found]}


# ── switched on by the worker ───────────────────────────────────────────────────────────────────────────────────

def switch_on(est, voc, folder: str, note=lambda t: None, always: bool = False):
    """(estimator, vocoder) to use: on the graphics card where it is right and quicker, else the given ones.
    The verdict is kept, so that the card is not tried at every start."""
    parts, want = os.path.join(os.path.dirname(folder), "card"), ways()
    if not want:
        return est, voc
    os.makedirs(folder, exist_ok=True)
    dit, bvg, verdict = (os.path.join(folder, f) for f in (f"diffusion-{VERSION}.onnx", f"vocoder-{VERSION}.onnx", "verdict.json"))
    try:
        ok = json.load(open(verdict, encoding="utf-8"))
        if ok["stamp"][0] < 3 or (not ok["way"] and time.time() - os.path.getmtime(verdict) > 20 * 3600 and ok.get("tried") != want):
            ok = None                                       # an older, less strict check; or a way could not be fetched that day
    except Exception:  # noqa: BLE001 - not tried yet
        ok = None
    try:
        if not ok:
            note("preparing the voice exchange for the graphics card (once, a few minutes)")
            if not os.path.exists(dit) or not os.path.exists(bvg):
                fetch(parts, note, ["tools"])
                if os.path.isdir(os.path.join(parts, "tools")):
                    sys.path.insert(0, os.path.join(parts, "tools"))
                if not os.path.exists(dit):
                    export_diffusion(est, dit)
                if not os.path.exists(bvg):
                    export_vocoder(voc, bvg)
            ok = compare(est, voc, folder, parts, dit, bvg, (w for w in want if fetch(parts, note, [w])), note)
            if always:
                ok.update(way=want[0], diffusion=True, vocoder=True)
            ok["stamp"] = [3]
            with open(verdict, "w", encoding="utf-8") as f:
                json.dump(ok, f)
        if not ok["way"]:
            note("graphics card: not used, the processor is quicker or the card cannot do it")
            return est, voc
        fetch(parts, note, [ok["way"]])
        prov = use(ok["way"], parts)
    except Exception as e:  # noqa: BLE001 - conversion failed: the processor does it, as before
        note(f"the graphics card is not used ({type(e).__name__}: {str(e)[:300]})")
        return est, voc
    note(f"graphics card: diffusion {'yes' if ok['diffusion'] else 'no'}, vocoder {'yes' if ok['vocoder'] else 'no'} ({NAMES[ok['way']]})")
    return (Diffusion(dit, prov, est, note) if ok["diffusion"] else est), (Vocoder(bvg, prov, voc, note) if ok["vocoder"] else voc)


if __name__ == "__main__":
    if sys.argv[1] == "probe":
        probe(*sys.argv[2:8])
    elif sys.argv[1] == "fetch":                        # when the voice exchange is installed: nothing to wait for later
        print("ready: " + (", ".join(fetch(sys.argv[2], lambda t: print(t, flush=True))) or "nothing for this computer"), flush=True)
