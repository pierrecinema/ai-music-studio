"""The voice exchange (Seed-VC) on graphics cards of AMD under Windows: audio.cpp over Vulkan.

The program is audio.cpp (https://github.com/0xShug0/audio.cpp, Apache-2.0), built by this project's workflow
(.github/workflows/audiocpp.yml) with a line per diffusion step. It uses ggml like the fast music engine: the work goes to the
card in small portions, so that Windows does not reset the graphics driver (DirectX 12 did that on a Radeon R9 290).
Settings → AI Engines → Voice exchange installs it together with its model (3.1 GB).

If it fails, services/revoice.py goes on with the processor. A run that never came to its end (driver crash, PC restarted) and
repeated failures are remembered: then it is not used until the voice exchange is installed again.
"""
from __future__ import annotations

import os
import queue
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

from services import voicetrain

MODEL = "seed-vc-mlx-q8_0.gguf"
MODEL_BYTES = 3120809440
BUILD = "2"             # of the program (build.txt next to it); build 1 lost the rhythm in songs of more than 30 s
MOST_FAILURES = 2
HIDDEN = getattr(subprocess, "CREATE_NO_WINDOW", 0)
STEP = re.compile(r"^\[STEP\] (\d+) (\d+)")


def _root() -> Path:
    return Path(os.environ.get("AMS_SEEDVC_DIR", "/nowhere"))


def _exe() -> Path:
    return _root() / "cpp" / ("audiocpp_cli.exe" if sys.platform == "win32" else "audiocpp_cli")


def _marks() -> Path:
    return _root() / "cpp" / "failed-2.txt"      # failed.txt (to 1.0.170): the music engine still held the card's memory


def _has_model() -> bool:
    try:
        return (_root() / "models" / "cpp" / MODEL).stat().st_size == MODEL_BYTES
    except OSError:
        return False


def installed() -> bool:
    try:
        return _exe().is_file() and (_root() / "cpp" / "build.txt").read_text(encoding="utf-8").strip() == BUILD and _has_model()
    except OSError:
        return False


def wait_for_update(report, cancelled, seconds: float = 120) -> None:
    """After an update of the app its main process fetches the new program (22 MB) at the start: a voice exchange that is started
    in that moment waits for it, instead of taking the slow processor."""
    if sys.platform != "win32" or installed() or not _has_model() or not (_root() / "cpp").is_dir():
        return
    report("Updating the program for the graphics card")
    end = time.time() + seconds
    while time.time() < end and not installed() and not cancelled():
        time.sleep(1)


def failures() -> int:
    try:
        return _marks().stat().st_size
    except OSError:
        return 0


def _cuda() -> bool:
    try:
        from services.hardware_detect import get_profile
        return get_profile().torch_device == "cuda"
    except Exception:  # noqa: BLE001
        return False


def ready() -> bool:
    return installed() and failures() < MOST_FAILURES and not _cuda()


def hint() -> str:
    """what the user can do for more speed: "install" (a card of AMD without its parts), "failed", or nothing"""
    if sys.platform != "win32" or _cuda():
        return ""
    if installed():
        return "failed" if failures() >= MOST_FAILURES else ""
    try:
        from services.capabilities import machine_now
        gpus = [g if isinstance(g, dict) else vars(g) for g in machine_now().gpus]
        return "install" if any(g.get("vendor") == "amd" for g in gpus) else ""
    except Exception:  # noqa: BLE001
        return ""


STALL_STEP = 150.0          # seconds without a sign of life between two steps (a slow card needs about 15 for one)
STALL_OTHER = 420.0         # ... while the models load, between two parts and for the sound at the end


def command(steps: int, auto_f0: bool, shift: int) -> list[str]:
    """only relative names: the program cannot open every path with an umlaut in it"""
    return ["--task", "svc", "--family", "seed_vc", "--task-route", "v1_svc", "--model", f"models/cpp/{MODEL}", "--backend",
            os.environ.get("AMS_VOICECPP_BACKEND", "vulkan"), "--audio", "in.wav", "--voice-ref", "ref.wav", "--out", "out.wav",
            "--num-inference-steps", str(steps), "--request-option", f"auto_f0_adjust={'true' if auto_f0 else 'false'}",
            "--request-option", f"semitone_shift={shift}", "--threads", str(max(1, min(8, (os.cpu_count() or 4) // 2)))]


def convert(source: str, target: str, out: str, steps: int, auto_f0: bool, step, cancelled, shift: int = 0, trained: str | None = None) -> str:
    """The singing in `source` with the voice of `target` (and its training, services/voicetrain.py). `step(i, n)` is called for every diffusion step."""
    root = _root()
    marks = _marks()
    before = failures()
    work = Path(tempfile.mkdtemp(prefix="run-", dir=root / "cpp"))
    here = f"cpp/{work.name}/"
    cmd = [f"{here}{a}" if a in ("in.wav", "ref.wav", "out.wav") else a for a in command(steps, auto_f0, shift)]
    lines: list[str] = []
    proc = None
    try:
        shutil.copyfile(source, work / "in.wav")
        shutil.copyfile(target, work / "ref.wav")
        voicetrain.put_into(root / "models" / "cpp" / MODEL, trained)
        with open(marks, "ab") as f:                    # stays when the PC goes down in the middle
            f.write(b"x")
        proc = subprocess.Popen([str(_exe()), *cmd], cwd=str(root), stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                text=True, encoding="utf-8", errors="replace", creationflags=HIDDEN)

        said: queue.Queue = queue.Queue()

        def read() -> None:
            for text in proc.stdout:
                said.put(text)
            said.put(None)
        threading.Thread(target=read, daemon=True).start()
        other = STALL_OTHER + 3 * _seconds(source)         # a long song needs longer for its sound at the end
        at, count = "0", 0
        _log(f"started on the graphics card, {steps} steps, {_seconds(source):.0f} s of singing")
        limit, last = other, time.monotonic()
        while True:
            if cancelled():
                proc.kill()
                break
            try:
                line = said.get(timeout=0.5)
            except queue.Empty:
                if time.monotonic() - last > limit:     # a stuck driver: the program would wait for the card for ever
                    _log(f"stuck at step {at}; it said: " + " | ".join(lines[-6:]))
                    raise RuntimeError(f"no progress on the graphics card for {limit:.0f} s") from None
                continue
            if line is None:
                break
            last = time.monotonic()
            m = STEP.match(line)
            if m:
                step(int(m[1]), int(m[2]))
                count += 1
                at = f"{m[1]} of {m[2]} ({count} in all)"
                limit = STALL_STEP if int(m[1]) < int(m[2]) else other
            elif line.strip():
                lines.append(line.strip()[:300])
        if cancelled():
            _log(f"cancelled at step {at}, last sign of the program {time.monotonic() - last:.0f} s ago; it said: " + " | ".join(lines[-6:]))
            _set(marks, before)
            raise RuntimeError("Cancelled")
        code = proc.wait()
        if code or not (work / "out.wav").is_file():
            print("[voice exchange] audio.cpp: " + " | ".join(lines[-12:]), file=sys.stderr, flush=True)
            raise RuntimeError(f"audio.cpp ended with {code}: {lines[-1] if lines else 'no message'}")
        shutil.move(str(work / "out.wav"), out)
        _set(marks, 0)
        return out
    finally:
        if proc and proc.poll() is None:
            proc.kill()
            try:
                proc.wait(15)
            except subprocess.TimeoutExpired:           # Windows cannot end it while the driver holds it
                pass
        shutil.rmtree(work, ignore_errors=True)


def _log(text: str) -> None:
    print("[voice exchange] " + text, file=sys.stderr, flush=True)


def _seconds(path: str) -> float:
    try:
        import soundfile as sf
        return float(sf.info(path).duration)
    except Exception:  # noqa: BLE001
        return 0.0


def forgive() -> None:
    """the first try of a song does not count: a song that fails twice is one failure"""
    _set(_marks(), max(0, failures() - 1))


def _set(marks: Path, n: int) -> None:
    if n:
        marks.write_bytes(b"x" * n)
    else:
        for _ in range(5):                              # a virus scanner may hold it for a moment
            try:
                marks.unlink(missing_ok=True)
                return
            except OSError:
                time.sleep(0.2)
