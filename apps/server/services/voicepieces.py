"""The voice exchange in pieces: only where somebody sings, and every finished piece is kept on the disk.

A song takes half an hour or more on an old graphics card. When the PC goes down in the middle, the pieces that are done are
taken over the next time; and the quiet stretches (an intro, a solo) cost no time at all.
"""
from __future__ import annotations

import hashlib
import os
import time
from pathlib import Path

import numpy as np

FOLDER = Path(os.environ.get("AMS_HOME", Path.home() / ".ai-music-studio")) / "voice_pieces"
LONGEST, SHORTEST = 45.0, 25.0      # seconds of a piece; one without a pause is cut at its quietest place between them
QUIET = 10 ** (-46 / 20)            # below the loud places of the singing: nobody sings
REST = 1.0                          # a pause at least this long is left out
MARGIN = 0.25                       # … but this much of it stays on both sides
JOIN = 0.3                          # silence between two lines in a piece
CROSS = 0.1                         # seconds on both sides of a cut in the middle of the singing
MOST, DAYS = 200, 14

Region = tuple[int, int, int, int]  # from, to, length of the fade in and out (samples)


def split(x: np.ndarray, sr: int) -> list[list[Region]]:
    """the pieces of the singing `x` (mono), each with the lines it holds"""
    n, hop = len(x), max(1, int(sr * 0.05))
    k = n // hop
    if k < 2:
        return [[(0, n, 0, 0)]]
    level = np.sqrt(np.mean(x[:k * hop].reshape(k, hop) ** 2, axis=1))
    top = float(np.percentile(level, 95))
    if top < 1e-5:
        return [[(0, n, 0, 0)]]
    on = np.flatnonzero(level > top * QUIET)
    breaks = np.flatnonzero(np.diff(on) * hop > REST * sr)
    starts, ends = on[np.r_[0, breaks + 1]], on[np.r_[breaks, len(on) - 1]] + 1
    edge, soft, cross = int(MARGIN * sr), int(0.01 * sr), int(CROSS * sr)
    lines: list[Region] = []
    for s, e in zip(starts, ends):
        i, j = max(0, int(s) * hop - edge), n if e >= k else min(n, int(e) * hop + edge)
        left = soft if i else 0
        while j - i > LONGEST * sr:
            a, b = (i + int(SHORTEST * sr)) // hop, (i + int(LONGEST * sr)) // hop - 3
            cut = (a + int(np.argmin(level[a:b]))) * hop
            lines.append((i, cut + cross, left, 2 * cross))
            i, left = cut - cross, 2 * cross
        lines.append((i, j, left, soft if j < n else 0))
    pieces: list[list[Region]] = [[]]
    size = 0.0
    for r in lines:
        long = (r[1] - r[0]) / sr + JOIN
        if pieces[-1] and size + long > LONGEST + 1:
            pieces.append([])
            size = 0.0
        pieces[-1].append(r)
        size += long
    return pieces


def take(x: np.ndarray, sr: int, piece: list[Region]) -> np.ndarray:
    """the lines of a piece behind each other"""
    gap = np.zeros(int(JOIN * sr), np.float32)
    return np.concatenate([p for i, j, _, _ in piece for p in (x[i:j].astype(np.float32), gap)])


def put(out: np.ndarray, new: np.ndarray, vsr: int, sr: int, piece: list[Region]) -> None:
    """the new singing of a piece (rate `vsr`) back to its places in `out` (also `vsr`)"""
    at, gap = 0, int(JOIN * sr)
    for i, j, fi, fo in piece:
        a, b = round(i * vsr / sr), min(len(out), round(j * vsr / sr))
        s = new[round(at * vsr / sr):][:b - a]
        w = np.ones(len(s), np.float32)
        fi, fo = min(len(s), round(fi * vsr / sr)), round(fo * vsr / sr)
        if fi:
            w[:fi] = np.linspace(0, 1, fi, dtype=np.float32)
        if fo:
            ramp = np.linspace(1, 0, fo, dtype=np.float32)
            from_ = b - a - fo                            # counted from where the line ends, also when the new singing is a little shorter
            m = len(s) - from_
            if m > 0 and from_ >= 0:
                w[from_:] *= ramp[:m]
        out[a:a + len(s)] += s * w
        at += j - i + gap


def key(samples: np.ndarray, *what) -> str:
    """a piece is the same only with the same singing, voice, training and settings; files count by what is in them"""
    h = hashlib.sha1(samples.tobytes())
    for w in what:
        if isinstance(w, Path):
            h.update(w.read_bytes())
        else:
            h.update(repr(w).encode())
        h.update(b"|")
    return h.hexdigest()


def kept(name: str) -> tuple[np.ndarray, int] | None:
    import soundfile as sf
    try:
        x, sr = sf.read(str(FOLDER / f"{name}.wav"), dtype="float32", always_2d=True)
        return x.mean(1), sr
    except Exception:  # noqa: BLE001 - not there (or cut off when the PC went down)
        return None


def keep(name: str, x: np.ndarray, sr: int) -> None:
    import soundfile as sf
    try:
        FOLDER.mkdir(parents=True, exist_ok=True)
        part = FOLDER / f"{name}.part"
        with open(part, "wb") as f:
            sf.write(f, x, sr, format="WAV", subtype="FLOAT")
            f.flush()
            os.fsync(f.fileno())                          # really on the disk: the next minute the PC may be off
        os.replace(part, FOLDER / f"{name}.wav")
        olds = sorted(FOLDER.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True)
        for n, p in enumerate(olds):
            if n >= MOST or time.time() - p.stat().st_mtime > DAYS * 86400:
                p.unlink(missing_ok=True)
    except OSError as e:
        print(f"[voice exchange] the piece could not be kept: {e}", flush=True)


def clear() -> None:
    """the song is finished: its pieces are not needed any more, and the same exchange made again is a new one"""
    for p in FOLDER.glob("*") if FOLDER.is_dir() else []:
        try:
            p.unlink()
        except OSError:
            pass
