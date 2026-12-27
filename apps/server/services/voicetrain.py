"""A trained voice (My Voice → Train the voice): small additions (LoRA) to the voice exchange model for one voice.

The training itself (services/seedvc_train.py) runs in the singer's Python environment and writes `trained.npz` next to the
voice's prompt.wav: for every trained layer two small matrices, <layer>.A (rank x in) and <layer>.B (out x rank).
The model's own weight W then becomes W + B @ A.

 - PyTorch (services/seedvc_worker.py) adds them in memory.
 - audio.cpp (services/voicecpp.py, AMD cards under Windows) reads one model file of 3.1 GB. The few tensors that are trained
   are written into that file in place: their places are fixed, because the file is always the same one (size checked at the
   installation; the table is seedvc_places.json). The original bytes are kept next to it, and `voice.txt` says whose voice is
   in the file, with a check sum of one tensor (a newly installed file is noticed). It is emptied before the first byte is written, so that a crash in the middle is repaired the next time.
"""
from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
import threading
from pathlib import Path

import numpy as np

from services import singer_env

FILE = "trained.npz"
BASE = "original"
_places: dict | None = None


def places() -> dict[str, list]:
    """layer -> [offset in the model file, out, in]; all of them are ggml q8_0"""
    global _places
    if _places is None:
        _places = json.loads(Path(__file__).with_name("seedvc_places.json").read_text(encoding="utf-8"))
    return _places


def trained_file(prompt: str) -> str | None:
    """the training that belongs to a voice (`prompt` = its prompt.wav), None when it was not trained"""
    p = Path(prompt).with_name(FILE)
    return str(p) if p.is_file() else None


def valid(path: str) -> bool:
    """every matrix fits the model: a voice file can come from another PC"""
    try:
        with np.load(path, allow_pickle=False) as z:
            names = {k[:-2] for k in z.files}
            if not names or len(z.files) != 2 * len(names) or not names <= set(places()):
                return False
            for n in names:
                a, b = z[n + ".A"], z[n + ".B"]
                _, rows, cols = places()[n]
                if a.ndim != 2 or b.ndim != 2 or a.shape[1] != cols or b.shape[0] != rows or a.shape[0] != b.shape[1] or a.shape[0] > 64 \
                        or not (np.isfinite(a).all() and np.isfinite(b).all()):
                    return False
        return True
    except Exception:  # noqa: BLE001
        return False


def softer(path: str, strength: float, folder: Path) -> str:
    """the same training with less effect (0..1), kept in `folder`"""
    st = os.stat(path)
    out = folder / (hashlib.sha1(f"{os.path.abspath(path)}|{st.st_size}|{st.st_mtime_ns}|{strength}".encode()).hexdigest()[:16] + ".npz")
    if not out.exists():
        folder.mkdir(parents=True, exist_ok=True)
        tmp = out.with_suffix(".tmp.npz")
        with np.load(path, allow_pickle=False) as z:
            np.savez(tmp, **{k: (z[k] * strength).astype(z[k].dtype) if k.endswith(".B") else z[k] for k in z.files})
        os.replace(tmp, out)
    return str(out)


# ── ggml q8_0: blocks of 32 values, a scale (half float) and 32 bytes ──

_BLOCK = np.dtype([("s", "<f2"), ("q", "i1", (32,))])


def size_of(rows: int, cols: int) -> int:
    return rows * cols // 32 * _BLOCK.itemsize


def unpack(raw: bytes, rows: int, cols: int) -> np.ndarray:
    b = np.frombuffer(raw, _BLOCK)
    return (b["s"].astype(np.float32)[:, None] * b["q"]).reshape(rows, cols)


def pack(w: np.ndarray) -> bytes:
    b = w.astype(np.float32).reshape(-1, 32)
    s = np.abs(b).max(axis=1) / 127
    out = np.zeros(len(b), _BLOCK)
    out["s"] = s
    out["q"] = np.rint(b / np.where(s > 0, s, 1)[:, None]).clip(-127, 127)
    return out.tobytes()


def _sum(model: Path) -> str:
    at, r, c = next(iter(places().values()))
    with open(model, "rb") as f:
        f.seek(at)
        return hashlib.sha256(f.read(size_of(r, c))).hexdigest()[:16]


def put_into(model: Path, trained: str | None) -> None:
    """Make `model` (the file of audio.cpp) the one for this voice; None = as it was delivered."""
    mark, keep = model.with_name("voice.txt"), model.with_name("original.bin")
    if trained:
        st = os.stat(trained)
        want = f"{os.path.abspath(trained)}|{st.st_size}|{st.st_mtime_ns}"
    else:
        want = BASE
    try:
        have = mark.read_text(encoding="utf-8")
    except OSError:
        have = "" if keep.exists() else BASE             # nothing was ever written into it
    if have == want == BASE or have == f"{want}|{_sum(model)}":
        return
    table = places()
    total = sum(size_of(r, c) for _, r, c in table.values())
    if not keep.exists() or keep.stat().st_size != total:
        if have != BASE:
            model.unlink(missing_ok=True)                # neither the original nor a known voice: it has to be loaded again
            raise RuntimeError("The model of the voice exchange is damaged: install the voice exchange again.")
        tmp = keep.with_suffix(".tmp")
        with open(model, "rb") as f, open(tmp, "wb") as o:
            for at, r, c in table.values():
                f.seek(at)
                o.write(f.read(size_of(r, c)))
            o.flush()
            os.fsync(o.fileno())
        os.replace(tmp, keep)
    layers = {}
    if trained:
        if not valid(trained):
            raise RuntimeError("The training of this voice cannot be read: train it again.")
        with np.load(trained, allow_pickle=False) as z:
            layers = {k: z[k].astype(np.float32) for k in z.files}
    with open(mark, "w", encoding="utf-8") as f:         # from here on the file is neither the one nor the other
        f.flush()
        os.fsync(f.fileno())
    with open(keep, "rb") as k, open(model, "r+b") as f:
        for name, (at, r, c) in table.items():
            raw = k.read(size_of(r, c))
            if name + ".A" in layers:
                raw = pack(unpack(raw, r, c) + layers[name + ".B"] @ layers[name + ".A"])
            f.seek(at)
            f.write(raw)
        f.flush()
        os.fsync(f.fileno())
    mark.write_text(want if want == BASE else f"{want}|{_sum(model)}", encoding="utf-8")


# ── the training ──

STEPS, MORE_STEPS = 100, 200            # MORE_STEPS with a lot of recorded material (as far as the time allows)
AT_MOST = 330               # seconds for the steps: a slow PC makes fewer of them (at least LEAST) instead of taking longer
LEAST = 30


def left(i: int, of: int, seconds: float) -> tuple[float, float]:
    """(done 0..1, seconds left) after `i` steps in `seconds`: the training ends with the steps or with the time"""
    each = seconds / max(1, i)
    n = max(LEAST, min(of, int(AT_MOST / max(each, 1e-6)) + 1))
    return min(1.0, i / n), max(0.0, (n - i) * each)


def material(prompt: str) -> tuple[str, float, int]:
    """(recording to learn from, seconds of singing at its start, steps): all that was recorded (train.wav, since 1.0.178),
    or the reference itself for a voice made earlier"""
    f = Path(prompt).with_name("train.wav")
    try:
        import soundfile as sf
        info = json.loads(f.with_name("voice.json").read_text(encoding="utf-8"))
        long = sf.info(str(f)).duration
        return str(f), min(long, max(0.0, float(info.get("train_sung") or 0))), int(max(STEPS, min(MORE_STEPS, long * 1.3)))
    except Exception:  # noqa: BLE001 - no such file, or not readable
        return prompt, 0.0, STEPS


def free_memory() -> str:
    try:
        import psutil
        return f"{psutil.virtual_memory().available / 1024 ** 3:.1f} GB memory free"
    except Exception:  # noqa: BLE001 - only for the log
        return "free memory unknown"


def train(prompt: str, report, cancelled) -> str:
    """Train the voice whose recording is `prompt`; `report(fraction, text, seconds left or None)`. Returns the file written next to it."""
    from services.revoice import SERVER, converter
    out = Path(prompt).with_name(FILE)
    d = os.environ["AMS_SEEDVC_DIR"]
    report(0.01, "Waiting for the voice exchange")
    while not converter.lock.acquire(timeout=1):
        if cancelled():
            raise RuntimeError("Cancelled")
    proc, over = None, threading.Event()
    source, sung, steps = material(prompt)
    try:
        print(f"[voice training] starts, up to {steps} steps, {free_memory()}", file=sys.stderr, flush=True)
        converter.stop()                                 # its models would take the memory the training needs
        singer_env.repair(lambda text: report(0.01, text), cancelled)
        if cancelled():
            raise RuntimeError("Cancelled")
        env = {**os.environ, "PYTHONUTF8": "1", "HF_HUB_OFFLINE": "1", "HF_HOME": os.path.join(d, "hf")}
        proc = subprocess.Popen([os.environ["AMS_SINGER_PYTHON"], "-u", str(Path(__file__).with_name("seedvc_train.py")), os.path.join(d, "repo"),
                                 os.path.join(d, "models"), source, str(out), str(steps), str(AT_MOST), str(LEAST), str(sung)], stdin=subprocess.DEVNULL,
                                stdout=subprocess.PIPE, stderr=None, text=True, encoding="utf-8", errors="replace", env=env, cwd=str(SERVER))

        def watch() -> None:
            while not over.wait(0.5):
                if cancelled():
                    proc.kill()
                    return
        threading.Thread(target=watch, daemon=True).start()
        report(0.02, "Loading the models")
        for line in proc.stdout:
            try:
                msg = json.loads(line)
            except ValueError:
                continue
            if not isinstance(msg, dict):
                continue
            if msg.get("error"):
                raise RuntimeError(msg["error"])
            if msg.get("done"):
                print(f"[voice training] finished, {free_memory()}", file=sys.stderr, flush=True)
                return str(out)
            if msg.get("stage") == "listen":
                report(0.05 + 0.2 * msg.get("part", 0) / max(1, msg.get("parts", 1)), "Listening to your recording")
            elif "step" in msg:
                f, rest = left(msg["step"], msg["of"], msg["seconds"])
                report(0.25 + 0.74 * f, "Learning your voice", rest)
                if msg["step"] % 20 == 0:
                    print(f"[voice training] step {msg['step']} of {msg['of']}, {msg['seconds']:.0f} s, loss {msg['loss']}", file=sys.stderr, flush=True)
        if not cancelled():
            try:
                code = proc.wait(10)
            except subprocess.TimeoutExpired:
                code = "none"
            print(f"[voice training] its program ended early, exit code {code}, {free_memory()}", file=sys.stderr, flush=True)
        raise RuntimeError("Cancelled" if cancelled() else "The training stopped (see the log): perhaps the memory of this PC was full. Close other programs and try again.")
    finally:
        over.set()
        if proc:
            if proc.poll() is None:
                try:
                    proc.wait(20 if out.is_file() and not cancelled() else 0.1)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()
            proc.stdout.close()
        out.with_name(out.name + ".tmp.npz").unlink(missing_ok=True)
        converter.lock.release()
