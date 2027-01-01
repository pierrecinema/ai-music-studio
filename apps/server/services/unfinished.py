"""Songs whose voice exchange was cut off (the PC went down, the app was closed): what is needed to go on with them."""
from __future__ import annotations

import json
import os
import shutil
import time
from pathlib import Path

FOLDER = Path(os.environ.get("AMS_HOME", Path.home() / ".ai-music-studio")) / "unfinished"
MOST, DAYS = 5, 14


def save(job_id: str, kind: str, request: dict, wav: str | None = None, **facts) -> Path | None:
    """`kind`: "song" (a new song, `wav` = as the music model made it) or "revoice" (a song of the library)"""
    try:
        d = FOLDER / f"{job_id}-{time.time_ns()}"
        d.mkdir(parents=True)
        if wav:
            shutil.copyfile(wav, d / "song.wav")
        part = d / "what.part"
        with open(part, "w", encoding="utf-8") as f:
            json.dump({"job": job_id, "kind": kind, "request": request, "created": time.time(), **facts}, f, ensure_ascii=False)
            f.flush()
            os.fsync(f.fileno())
        os.replace(part, d / "what.json")
        return d
    except OSError as e:
        print(f"[music_gen] the song could not be kept for later: {e}", flush=True)
        return None


def items() -> list[dict]:
    """newest first, each with its "id"; old and broken ones are deleted"""
    out = []
    for d in sorted(FOLDER.iterdir(), key=lambda p: p.name.rsplit("-", 1)[-1], reverse=True) if FOLDER.is_dir() else []:
        try:
            it = json.loads((d / "what.json").read_text(encoding="utf-8"))
            if time.time() - it["created"] < DAYS * 86400 and len(out) < MOST and (it["kind"] != "song" or (d / "song.wav").is_file()):
                out.append({**it, "id": d.name})
                continue
        except (OSError, ValueError, KeyError):
            pass
        if time.time() - d.stat().st_mtime > 60:          # a fresh one may be in the middle of being written
            shutil.rmtree(d, ignore_errors=True)
    return out


def drop(d: Path | None) -> None:
    if d:
        shutil.rmtree(d, ignore_errors=True)


def drop_job(job_id: str) -> None:
    for d in FOLDER.glob(f"{job_id}-*") if FOLDER.is_dir() else []:
        drop(d)
