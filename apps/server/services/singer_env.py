"""The singer's Python environment (built-in voices, voice exchange, My Voice): repairs what an installer left behind.

NumPy: the installer of 1.0.196 and older let pip replace NumPy 1.26 by NumPy 2 (matplotlib asks for contourpy 1.4, which
wants NumPy 2; only with Python 3.12, issue #489). PyTorch 2.2 cannot work with NumPy 2: "Numpy is not available".
PyTorch: an RTX 50 card (compute capability 12) needs PyTorch 2.7.1 with CUDA 12.8. An environment made by an old installer,
or for an older card, has PyTorch 2.2 with CUDA 12.1: "no kernel image is available for execution on the device".
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

PINS = ["numpy<2", "contourpy<1.4"]
# the same versions as installSinger() in apps/desktop/src/main/engines.ts
TORCH = ["torch==2.7.1", "torchaudio==2.7.1"]
TORCH_FROM = ["--index-url", "https://download.pytorch.org/whl/cu128"]
TORCH_GB = 12                                  # about 3 GB to download, unpacked next to the old one before that is removed
_lock = threading.Lock()
_torch_failed = False                          # not 3 GB again for every song: the next try is after a restart of the app


def _libs(python: str) -> list[Path]:
    env = Path(python).parents[1]
    return [p for p in (env / "Lib" / "site-packages", *env.glob("lib/python3*/site-packages")) if p.is_dir()]


def broken(python: str) -> bool:
    return any([*p.glob("numpy-2*.dist-info")] and [*p.glob("torch-2.2.*.dist-info")] for p in _libs(python))


def _capability() -> float:
    """compute capability of the NVIDIA card (12.0 = RTX 50), 0 without one"""
    try:
        r = subprocess.run(["nvidia-smi", "--query-gpu=compute_cap", "--format=csv,noheader"], stdin=subprocess.DEVNULL, capture_output=True,
                           text=True, timeout=8, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        return float(r.stdout.strip().splitlines()[0])
    except (OSError, subprocess.SubprocessError, ValueError, IndexError):
        return 0.0


def too_old_for_card(python: str) -> bool:
    """PyTorch 2.2 for NVIDIA cards together with a card it does not know. The build for the processor (+cpu) is left alone."""
    return any([*p.glob("torch-2.2.*+cu*.dist-info")] for p in _libs(python)) and _capability() >= 10


def _pip(python: str, args: list[str], seconds: float, cancelled=lambda: False) -> bool:
    print("[singer] pip " + " ".join(args), file=sys.stderr, flush=True)
    try:
        # its output goes to the log: a pipe nobody reads would stop it
        proc = subprocess.Popen([python, "-m", "pip", *args], stdin=subprocess.DEVNULL, stdout=sys.stderr,
                                stderr=subprocess.STDOUT, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except (OSError, ValueError) as e:
        print(f"[singer] the repair failed: {e}", file=sys.stderr, flush=True)
        return False
    end = time.monotonic() + seconds
    while proc.poll() is None:
        if cancelled() or time.monotonic() > end:
            proc.kill()
            proc.wait()
            break
        time.sleep(0.3)
    if proc.returncode:
        print("[singer] the repair did not finish", file=sys.stderr, flush=True)
    return proc.returncode == 0


def _new_torch(python: str, cancelled) -> bool:
    """First everything is downloaded (Cancel works, the old PyTorch stays), then it is swapped in one go, which is not interrupted."""
    folder = Path(python).parents[1] / "new-torch"
    shutil.rmtree(folder, ignore_errors=True)
    try:
        return (_pip(python, ["download", "--progress-bar", "off", "--no-cache-dir", "--only-binary=:all:", "-d", str(folder), *TORCH, *TORCH_FROM], 7200, cancelled)
                and _pip(python, ["install", "--no-index", "--find-links", str(folder), *TORCH], 1800))
    finally:
        shutil.rmtree(folder, ignore_errors=True)


def repair(note=lambda text: None, cancelled=lambda: False) -> None:
    """Before the singer's Python starts. Quick when nothing is wrong; a failed repair is only written to the log."""
    global _torch_failed
    python = os.environ.get("AMS_SINGER_PYTHON")
    if not python:
        return
    with _lock:
        if not _torch_failed and too_old_for_card(python):
            if shutil.disk_usage(Path(python).parents[1]).free < TORCH_GB * 1024 ** 3:
                print(f"[singer] this PyTorch does not know the RTX 50 card, the right one needs {TORCH_GB} GB of free space", file=sys.stderr, flush=True)
                note(f"The voices need {TORCH_GB} GB of free disk space once, to install PyTorch for your RTX 50 card")
                _torch_failed = True
            else:
                note("Installing PyTorch for your RTX 50 card (once, about 3 GB, can take a while)")
                if not _new_torch(python, cancelled) and not cancelled():
                    _torch_failed = True
        if not cancelled() and broken(python):
            note("Repairing the singer's packages (once, needs the internet)")
            _pip(python, ["install", *PINS], 600)
