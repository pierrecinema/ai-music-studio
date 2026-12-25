"""The singer's Python environment (built-in voices, voice exchange, My Voice): repairs what an installer left behind.

The installer of 1.0.196 and older let pip replace NumPy 1.26 by NumPy 2 (matplotlib asks for contourpy 1.4, which wants
NumPy 2; only with Python 3.12, issue #489). PyTorch 2.2 cannot work with NumPy 2: "Numpy is not available".
"""
from __future__ import annotations

import os
import subprocess
import sys
import threading
from pathlib import Path

PINS = ["numpy<2", "contourpy<1.4"]
_lock = threading.Lock()


def broken(python: str) -> bool:
    env = Path(python).parents[1]
    libs = [p for p in (env / "Lib" / "site-packages", *env.glob("lib/python3*/site-packages")) if p.is_dir()]
    return any([*p.glob("numpy-2*.dist-info")] and [*p.glob("torch-2.2.*.dist-info")] for p in libs)


def repair(note=lambda text: None) -> None:
    """Before the singer's Python starts. Quick when nothing is wrong; a failed repair is only written to the log."""
    python = os.environ.get("AMS_SINGER_PYTHON")
    if not python:
        return
    with _lock:
        if not broken(python):
            return
        note("Repairing the singer's packages (once, needs the internet)")
        print("[singer] NumPy 2 does not fit PyTorch 2.2: putting NumPy 1.26 back", file=sys.stderr, flush=True)
        try:
            r = subprocess.run([python, "-m", "pip", "install", *PINS], stdin=subprocess.DEVNULL, capture_output=True, text=True,
                               errors="replace", timeout=600, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            if r.returncode:
                print("[singer] the repair failed: " + (r.stderr or r.stdout)[-500:], file=sys.stderr, flush=True)
        except (OSError, subprocess.SubprocessError) as e:
            print(f"[singer] the repair failed: {e}", file=sys.stderr, flush=True)
