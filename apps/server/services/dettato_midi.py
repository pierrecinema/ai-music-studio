"""Dettato by Nathan Mills (Apache-2.0, code and models): hears the notes of a whole song at once and sorts them by instrument, without
splitting the song into stems first. Package "dettato" (Settings → AI Engines), 113 MB of models, downloaded once.

About twice the length of the song on a processor with 4 cores, seconds on an NVIDIA card. Its weak spot, as its author says too: a note can
land in the track of another instrument."""
from __future__ import annotations

import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

# repository: (revision, sha256 of config.json, sha256 of model.safetensors)
MODELS = {
    "dettato": ("a0d1e354d282c4ed458b83b287065587979b053e", "d56621d0485d9372c96a5a49279217bed7848b3a6c0290af44caf9f63facb0ff",
                "696d22c5341c6e3df1bdb5670cb7945b65aa36f06811dfa5dfe73dc06cd53be5"),
    "dettato-evidence": ("5633f28ee330a48bc31bdd3f9f98bb1a71206141", "5052292c6442556ffc86a849842b227f8a78a31580caa69b63057b2462c769cd",
                         "25f06767a6ad72a9d409701b11ae500bd54622b3d7ddde8dd51152a148a3833a"),
    "dettato-grouper": ("f38cc0ce8d318cc3de559c91362b5db34343d751", "025e37426753b3b6b648d905d004bad94d4bce49f81511d7125fc37dd468e667",
                        "4d46f18dc59201d4392b5ee31a3e0640ea89268cf1fa7b8b087dcd910193e07c"),
    "dettato-drums": ("97801f2328e32e4c87b12586aa81121f62cacacb", "99e1e546a015c9527cde1e58d52e0a6f00ba41f375c685604abd54dd4a0b61e2",
                      "fbdf6243f721dc2e445270671a9361104028d331b6b9d4641ce24102cdef9613"),
}
PART_TEXT = {"notes": "Hearing the notes", "tracks": "Sorting the notes by instrument", "drums": "Hearing the drums"}
PART_SPAN = {"notes": (0.03, 0.8), "tracks": (0.8, 0.9), "drums": (0.9, 1.0)}


def installed() -> bool:
    return importlib.util.find_spec("dettato") is not None


def weights(stage=lambda text: None) -> str:
    """The folder with the four models"""
    from services import beats
    root = os.path.join(os.path.dirname(beats.model_path()), "dettato")
    for repo, (rev, *shas) in MODELS.items():
        for name, sha in zip(("config.json", "model.safetensors"), shas):
            url = f"https://huggingface.co/kobimusic/{repo}/resolve/{rev}/{name}"
            if not beats.fetch(url, sha, os.path.join(root, repo, name), "Dettato", stage):
                raise RuntimeError("The Dettato models could not be downloaded from huggingface.co. Check the internet connection and try again.")
    return root


def memory_needed(seconds: float) -> float:
    """GB: the program itself and about 10 MB for each second of the song (measured 1.6 GB at 30 s)"""
    return 1.4 + seconds * 0.0103


def kind_of(program: int, name: str, drums: bool) -> str:
    """Which of the parts of the page (vocals, bass, drums, piano, guitar, other) an instrument belongs to"""
    if drums:
        return "drums"
    if any(w in name.lower() for w in ("voice", "vocal", "sing")) or program in (52, 53, 54):
        return "vocals"
    return "piano" if program < 8 else "guitar" if 24 <= program < 32 else "bass" if 32 <= program < 40 else "other"


def _wav(path: str, out: str) -> float:
    """The song as a file the worker can read in any case; returns its length"""
    import soundfile as sf
    try:
        x, sr = sf.read(path, dtype="float32", always_2d=True)
        sf.write(out, x.mean(1), sr, subtype="FLOAT")
    except Exception:  # noqa: BLE001 - m4a and others: ffmpeg
        from services.master_export import ffmpeg_exe
        exe = ffmpeg_exe()
        if not exe or subprocess.run([exe, "-v", "error", "-y", "-i", path, "-ac", "1", "-c:a", "pcm_f32le", out], capture_output=True).returncode:
            raise RuntimeError("The file could not be read as audio.")
    return sf.info(out).duration


def transcribe(path: str, report=lambda f, text: None, cancelled=lambda: False, log=print) -> list[dict]:
    """[{"name", "program", "kind", "notes": [{"pitch", "start", "end", "velocity"}]}], the instruments with the most notes first"""
    root = weights(lambda t: report(0.0, t))
    with tempfile.TemporaryDirectory(prefix="dettato_") as tmp:
        wav, out = os.path.join(tmp, "song.wav"), os.path.join(tmp, "notes.json")
        seconds = _wav(path, wav)
        import psutil
        free, need = psutil.virtual_memory().available / 1e9, memory_needed(seconds)
        if need > free:
            raise RuntimeError(f"Dettato needs about {need:.1f} GB of free memory for this song, and {free:.1f} GB are free. "
                               "Close other programs, or convert with the standard method.")
        report(0.01, "Loading Dettato")
        flags = {"creationflags": subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {}
        proc = subprocess.Popen([sys.executable, "-u", str(Path(__file__).with_name("dettato_worker.py")), wav, out],
                                env={**os.environ, "DETTATO_WEIGHTS": root, "PYTHONUTF8": "1"},
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace", **flags)
        said: list[str] = []
        now = {"f": 0.01, "text": "Loading Dettato"}

        def read() -> None:
            for line in proc.stdout:
                part, _, f = line[1:].strip().partition(" ")
                if line.startswith("@") and part in PART_SPAN:
                    a, b = PART_SPAN[part]
                    now.update(f=a + (b - a) * float(f), text=PART_TEXT[part])
                elif line.strip():
                    said.append(line.rstrip())
                    log(f"dettato: {line.rstrip()}")

        t = threading.Thread(target=read, daemon=True)
        t.start()
        try:
            while proc.poll() is None:
                if cancelled():
                    raise RuntimeError("Cancelled")
                report(now["f"], now["text"])
                time.sleep(0.5)
        finally:
            if proc.poll() is None:
                proc.kill()
            proc.wait()
            t.join(5)
        if proc.returncode or not os.path.exists(out):
            raise RuntimeError("Dettato stopped: " + (said[-1][:300] if said else f"code {proc.returncode}, probably too little memory"))
        with open(out, encoding="utf-8") as f:
            tracks = json.load(f)["tracks"]
    parts = [{"name": x["name"], "program": x["program"], "kind": kind_of(x["program"], x["name"], x["drums"]),
              "notes": [{"start": a, "end": b, "pitch": int(p), "velocity": int(v)} for a, b, p, v in x["notes"]]} for x in tracks]
    return sorted(parts, key=lambda p: -len(p["notes"]))
