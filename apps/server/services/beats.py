"""Where the beats and the first beats of the bars are, followed through the whole song.

"Beat This!" (Foscarin, Schlüter, Widmer; JKU Linz, ISMIR 2024, MIT licence) looks at 30 seconds at a time and says for every 20 ms how much
it sounds like a beat and like a "one". From that: one beat after the other, allowed to wander like a band or a song made by a model
does, and one place of the "one" for the whole song.

Why not only services/samples.analyze: it fits one tempo through everything and takes the loudest low end for the beat. In a real house
track that was the off-beat (everything half a beat late), in one song 129.7 BPM instead of 98.
"""
from __future__ import annotations

import os
import urllib.request
from functools import lru_cache

import numpy as np

FILE = "beat_this_final0.onnx"
URL = "https://huggingface.co/openmirlab/beat-this-onnx/resolve/main/" + FILE
SHA256 = "44405c59fe2448e89bada9b2aba865268f510a4e7643cec91023fdf92497981d"
SR, HOP, FFT, MELS = 22050, 441, 1024, 128
FPS = SR // HOP                               # 50 frames a second
WINDOW, BORDER = 1500, 6


def model_path(folder: str | None = None) -> str:
    if not folder:
        from services.acecpp import models_dir
        folder = models_dir() or os.path.join(os.path.expanduser("~"), ".cache", "ai-music-studio")
    return os.path.join(folder, FILE)


def ensure(folder: str | None = None, stage=lambda text: None, opener=urllib.request.urlopen) -> str | None:
    """The model file (83 MB, downloaded once); None when it cannot be had: the older measuring is used then."""
    return fetch(URL, SHA256, model_path(folder), "the beat finder", stage, opener)


def fetch(url: str, sha256: str, path: str, name: str, stage=lambda text: None, opener=urllib.request.urlopen) -> str | None:
    """A small model file, downloaded once and checked; None when it cannot be had"""
    import hashlib
    if os.path.isfile(path):
        return path
    part = path + ".part"
    try:
        stage(f"downloading {name} (only the first time)")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        digest = hashlib.sha256()
        with opener(urllib.request.Request(url), timeout=60) as r, open(part, "wb") as f:
            while data := r.read(1 << 20):
                f.write(data)
                digest.update(data)
        if digest.hexdigest() != sha256:
            raise OSError("the file is not the expected one")
        os.replace(part, path)
        return path
    except OSError as e:
        print(f"[models] {name} could not be downloaded: {e}", flush=True)
        try:
            os.unlink(part)
        except OSError:
            pass
        return None


# ── what the model sees ───────────────────────────────────────────────────────

@lru_cache(maxsize=1)
def _mel() -> np.ndarray:
    """(128, 513) triangles from 30 to 11000 Hz on the Slaney scale, height 1"""
    step, knee, log = 200 / 3, 1000.0, np.log(6.4) / 27
    to = lambda f: f / step if f < knee else knee / step + np.log(f / knee) / log  # noqa: E731
    m = np.linspace(to(30.0), to(11000.0), MELS + 2)
    hz = np.where(m < knee / step, m * step, knee * np.exp(log * (m - knee / step)))
    f = np.linspace(0, SR / 2, FFT // 2 + 1)
    up = (f[None] - hz[:-2, None]) / (hz[1:-1] - hz[:-2])[:, None]
    down = (hz[2:, None] - f[None]) / (hz[2:] - hz[1:-1])[:, None]
    return np.maximum(0, np.minimum(up, down)).astype(np.float32)


def spectrum(mono: np.ndarray) -> np.ndarray:
    """(frames, 128)"""
    y = np.pad(mono.astype(np.float32), FFT // 2, mode="reflect" if len(mono) > FFT else "constant")
    win = (0.5 - 0.5 * np.cos(2 * np.pi * np.arange(FFT) / FFT)).astype(np.float32)
    n = 1 + (len(y) - FFT) // HOP
    out = np.empty((n, MELS), np.float32)
    for a in range(0, n, 2000):                                          # in pieces: a long song needs little memory
        idx = np.arange(a, min(n, a + 2000))[:, None] * HOP + np.arange(FFT)[None]
        out[a:a + 2000] = np.abs(np.fft.rfft(y[idx] * win, axis=1)).astype(np.float32) @ _mel().T
    return np.log1p(1000 / np.sqrt(FFT) * out).astype(np.float32)


def _listen(spec: np.ndarray, path: str) -> tuple[np.ndarray, np.ndarray]:
    """How much every frame is a beat, and how much a "one" (logits: over 0 is yes)"""
    import onnxruntime as ort
    o = ort.SessionOptions()
    o.log_severity_level = 3
    model = ort.InferenceSession(path, sess_options=o, providers=["CPUExecutionProvider"])
    n = len(spec)
    starts = np.arange(-BORDER, max(1, n - BORDER), WINDOW - 2 * BORDER)
    if n > WINDOW - 2 * BORDER:
        starts[-1] = n - (WINDOW - BORDER)
    beat, one = np.full(n, -30.0), np.full(n, -30.0)
    for s in starts[::-1]:
        x = spec[max(s, 0):s + WINDOW]
        x = np.pad(x, ((max(0, -s), max(0, min(BORDER, s + WINDOW - n))), (0, 0)))
        got = model.run(["beat", "downbeat"], {"spect": x[None]})
        for whole, part in ((beat, got[0][0]), (one, got[1][0])):
            whole[s + BORDER:s + len(x) - BORDER] = part[BORDER:len(x) - BORDER]
    return beat, one


# ── from there to beats (pure) ────────────────────────────────────────────────

def follow(beat: np.ndarray) -> np.ndarray | None:
    """The beats in frames, one after the other: every distance may differ a little from the usual one. None without a rhythm."""
    n = len(beat)
    clear = [k for k in range(3, n - 3) if beat[k] > 0 and beat[k] == beat[k - 3:k + 4].max()]
    gaps = np.diff(clear)
    gaps = gaps[(gaps >= 14) & (gaps <= 75)]                               # 40 to 214 BPM
    if len(gaps) < 8:
        return None
    count = np.convolve(np.bincount(gaps, minlength=80).astype(float), [0.5, 1, 0.5], "same")
    usual = float(gaps[np.abs(gaps - count.argmax()) <= 2].mean())
    lags = np.arange(int(usual * 0.8), int(np.ceil(usual * 1.25)) + 1)
    cost = -120 * np.log(lags / usual) ** 2
    act = np.log(np.maximum(1 / (1 + np.exp(-np.clip(beat, -30, 30))), 1e-4)) - np.log(0.02)
    total, back = act.copy(), np.full(n, -1)
    for t in range(lags[0], n):
        m = lags[lags <= t]
        v = total[t - m] + cost[: len(m)]
        j = int(v.argmax())
        if v[j] > 0:
            total[t] += v[j]
            back[t] = t - m[j]
    t = int(np.argmax(total))                                             # the last beat: nothing is counted on into a silent end
    path = []
    while t >= 0:
        path.append(t)
        t = back[t]
    path = np.array(path[::-1], float)
    for i, k in enumerate(path.astype(int)):                              # onto the peak next to it, between two frames
        if 2 < k < n - 3:
            k += int(np.argmax(beat[k - 2:k + 3])) - 2
            path[i] = k
            a, b, c = beat[k - 1], beat[k], beat[k + 1]
            if a - 2 * b + c < 0:
                path[i] += np.clip(0.5 * (a - c) / (a - 2 * b + c), -0.5, 0.5)
    return path if len(path) >= 8 else None


def smooth(t: np.ndarray, width: int = 8) -> np.ndarray:
    """Every beat where its neighbours say it is: frames are 20 ms apart, a song is steadier than that. Single wrong ones do not count."""
    out = t.copy()
    for i in range(len(t)):
        a, b = max(0, i - width), min(len(t), i + width + 1)
        k, z = np.arange(a, b) - i, t[a:b]
        c = np.polyfit(k, z, 1)
        off = np.abs(z - np.polyval(c, k))
        good = off <= max(0.012, 2 * float(np.median(off)))
        if good.sum() >= 4:
            c = np.polyfit(k[good], z[good], 1)
        out[i] = np.polyval(c, 0)
    return out


def ones(one: np.ndarray, frames: np.ndarray) -> tuple[int, float]:
    """(which of the first four beats is a "one", how clear that is: 0 = not at all)"""
    v = np.array([one[max(0, int(k) - 2):int(k) + 3].max() for k in np.round(frames)])
    votes = np.array([np.clip(v[j::4], -6, 6).mean() for j in range(4)])
    order = np.sort(votes)
    return int(votes.argmax()), float(order[-1] - order[-2])


def track(mono: np.ndarray, sr: int, folder: str | None = None, listen=None) -> dict | None:
    """{"beats": seconds of every beat, "one": index of the first beat 1, "sure", "bpm", "steady"}, or None (no model, no rhythm)."""
    path = model_path(folder)
    if listen is None:
        if not os.path.isfile(path):
            return None
        listen = lambda spec: _listen(spec, path)  # noqa: E731
    try:
        if sr != SR:
            from services.library import resample
            mono = resample(mono[:, None], sr, SR)[:, 0]
        beat, one = listen(spectrum(mono))
        frames = follow(beat)
    except Exception as e:  # noqa: BLE001 - without it the older measuring is used
        print(f"[beats] {e}", flush=True)
        return None
    if frames is None:
        return None
    t = smooth(frames / FPS)
    k = np.arange(len(t))
    slope, start = np.polyfit(k, t, 1)
    if np.abs(t - (start + slope * k)).max() < 0.03:                      # made on a grid: the straight line is more exact, at the
        near = 60 / slope                                                 # tempo it was made with
        for step in (1.0, 0.5):
            r = round(near / step) * step
            if abs(r - near) * len(t) * slope / near < 0.012 * 2:          # less than 12 ms off at both ends
                slope = 60 / r
                start = float(np.median(t - slope * k))
                break
        t, steady = start + slope * k, True
    else:
        slope, steady = float(np.median(np.diff(t))), False               # a jump in the middle does not change the tempo
    first, sure = ones(one, frames)
    return {"beats": t, "one": first, "sure": sure, "bpm": round(60 / slope, 3), "steady": steady}
