"""Is a vocal track rapped / spoken, or sung? For the pitch of the voice exchange (services/revoice.py).

A rapped voice may be moved to the height of the user's own voice: it has no melody that has to fit the music. A sung voice may
not, or it is out of key. The words of the prompt alone do not tell (many rap songs have a sung hook), so both have to agree:
the prompt says rap, and nothing in the vocals sounds sung.

Measured on the demo songs (40 s each): `grid` (how well the held pitches sit on one grid of semitones) is 0.13 to 0.37 for
rap and shouted rock, 0.54 to 0.81 for sung songs; `held` (the share of notes held for 0.2 s) is 0.05 to 0.40 and 0.27 to 0.80.
"""
from __future__ import annotations

import re

import numpy as np

HOP = 0.02
RAP = re.compile(r"\b(rap|rapper|rapped|rapping|raps|hip[ -]?hop|trap|drill|boom[ -]?bap|spoken|sprechgesang|mc)\b", re.I)
NO_RAP = re.compile(r"\b(no|without|kein|keine|keinen|ohne)\s+(rap|rapping|spoken)\b", re.I)


def says_rap(words: str) -> bool:
    return bool(RAP.search(NO_RAP.sub(" ", words or "")))


def notes(x: np.ndarray, sr: int) -> np.ndarray:
    """the pitch every 20 ms as a MIDI note number with fraction, 0 where nothing is voiced"""
    if x.ndim > 1:
        x = x.mean(axis=1)
    k = max(1, sr // 11025)
    x = x[: len(x) // k * k].reshape(-1, k).mean(axis=1).astype(np.float32)
    rate = sr / k
    frame, hop, lo, hi = int(rate * 0.05), int(rate * HOP), int(rate / 600), int(rate / 70)
    count = (len(x) - frame) // hop
    if count < 1:
        return np.zeros(0)
    n = 1
    while n < 2 * frame:
        n *= 2
    out = np.zeros(count)
    level = np.array([np.sqrt(np.mean(x[i * hop:i * hop + frame] ** 2)) for i in range(count)])
    floor = 0.15 * np.percentile(level, 95)
    weight = frame / (frame - np.arange(hi))
    for a in range(0, count, 2000):                              # in portions: a long song would need much memory
        idx = np.arange(a, min(count, a + 2000))
        f = x[np.arange(frame)[None] + hop * idx[:, None]]
        f = f - f.mean(axis=1, keepdims=True)
        ac = np.fft.irfft(np.abs(np.fft.rfft(f, n, axis=1)) ** 2, axis=1)[:, :hi]
        s = (ac / (ac[:, :1] + 1e-9) * weight)[:, lo:]
        best = s.max(axis=1)
        for j in np.flatnonzero((best >= 0.6) & (level[idx] >= max(floor, 1e-4))):
            r = s[j]
            top = np.flatnonzero((r[1:-1] > r[:-2]) & (r[1:-1] >= r[2:]) & (r[1:-1] > 0.9 * best[j]))
            if not len(top):
                continue
            t = top[0] + 1                                       # the first high peak: a later one is an octave too low
            p, q, u = r[t - 1], r[t], r[t + 1]
            d = 0.5 * (p - u) / (p - 2 * q + u) if p - 2 * q + u else 0.0
            out[idx[j]] = 12 * np.log2(rate / (lo + t + d) / 440) + 69
    return out


def held(m: np.ndarray, seconds: float = 0.2) -> float:
    """the share of the voiced time that belongs to notes held for `seconds` (within half a semitone up and down)"""
    w, voiced = int(seconds / HOP), m > 0
    if len(m) < w or not voiced.any():
        return 0.0
    v = np.lib.stride_tricks.sliding_window_view(m, w)
    good = (v.min(axis=1) > 0) & (v.max(axis=1) - v.min(axis=1) <= 1.0)
    mark = np.zeros(len(m), bool)
    for i in np.flatnonzero(good):
        mark[i:i + w] = True
    return float(mark.sum() / voiced.sum())


def grid(m: np.ndarray) -> float:
    """0 = the slow parts of the pitch lie anywhere, 1 = all of them on one grid of semitones"""
    if len(m) < 3:
        return 0.0
    v, d = m > 0, np.abs(np.diff(m))
    slow = np.zeros(len(m), bool)
    slow[1:-1] = v[:-2] & v[1:-1] & v[2:] & (d[:-1] < 0.35) & (d[1:] < 0.35)
    p = m[slow]
    return float(abs(np.exp(2j * np.pi * p).mean())) if len(p) >= 50 else 0.0


def sounds_rapped(m: np.ndarray) -> bool:
    """nothing in it sounds sung: neither the whole nor a part of 10 s (a sung hook)"""
    if (m > 0).sum() < 100 or held(m) > 0.45 or grid(m) > 0.42:
        return False
    w = int(10 / HOP)
    for a in range(0, max(1, len(m) - w // 2), w // 2):
        part = m[a:a + w]
        if (part > 0).sum() >= 100 and held(part) > 0.55 and grid(part) > 0.55:
            return False
    return True
