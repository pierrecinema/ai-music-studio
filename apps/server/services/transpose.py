"""Moves music by some semitones without changing its length (new songs for an own voice, services/revoice.py).

A phase vocoder with locked peaks: every peak of the spectrum is carried on with its own phase and takes the bins around it
along; where a note starts, its phase is taken as it is, so attacks stay sharp. Drums are not meant to go through here: they
have no key, and unchanged they keep their punch. ffmpeg's rubberband was measured with held chords (24.12.2026): the noise
beside the notes was as loud as the notes.
"""
from __future__ import annotations

import numpy as np

SIZE = 4096                 # samples per frame at 44.1 / 48 kHz: long enough to tell bass notes apart
OVERLAP = 4


def _frames(x: np.ndarray, at: np.ndarray, window: np.ndarray) -> np.ndarray:
    """the spectra (frame, bin, channel) of the frames that start at the samples `at`"""
    n = len(window)
    return np.fft.rfft(x[at[:, None] + np.arange(n)[None]] * window[None, :, None], axis=1).astype(np.complex64)


def _stretch(x: np.ndarray, factor: float) -> np.ndarray:
    """(samples, channels) `factor` times as long, at the same pitch"""
    n, hop = SIZE, SIZE // OVERLAP
    window = np.hanning(n + 1)[:-1].astype(np.float32)
    length = int(round(len(x) * factor))
    pad = np.zeros((2 * n, x.shape[1]), np.float32)
    x = np.concatenate([pad, x.astype(np.float32), pad])
    count = length // hop + OVERLAP + 1
    out = np.zeros((count * hop + 2 * n, x.shape[1]), np.float32)
    bins = np.arange(n // 2 + 1)
    last = None
    for first in range(0, count, 256):                              # some frames at a time: little memory for a long song
        k = np.arange(first, min(count, first + 256))
        middle = (k * hop - n // 2) / factor                        # where the middle of the frame lies in the song
        at = np.clip(np.round(middle - n / 2 + 2 * n).astype(int) + 0, hop, len(x) - n)
        now, before = _frames(x, at, window), _frames(x, at - hop, window)
        size = np.abs(now).sum(2)
        for i in range(len(k)):
            s = now[i]
            if last is not None:
                a = size[i]
                peak = np.flatnonzero((a[2:-2] > a[1:-3]) & (a[2:-2] >= a[3:-1]) & (a[2:-2] > a[:-4]) & (a[2:-2] >= a[4:])) + 2
                if len(peak):
                    turn = (last[peak] * np.conj(before[i][peak])).sum(1)
                    turn = turn / np.maximum(np.abs(turn), 1e-12)
                    # a note starts here: its own phase
                    turn[a[peak] > 3 * np.abs(last[peak]).sum(1)] = 1
                    s = s * turn[np.searchsorted((peak[1:] + peak[:-1]) / 2, bins)][:, None]
            last = s
            p = k[i] * hop
            out[p:p + n] += np.fft.irfft(s, n, axis=0).astype(np.float32) * window[:, None]
    # the middle of frame 0 lies n / 2 before the start of the song
    return out[n:n + length] / (1.5 * OVERLAP / 4)


def transpose(x: np.ndarray, sr: int, semitones: float) -> np.ndarray:
    """(samples, channels) moved by `semitones`, as long as before"""
    from scipy.signal import resample_poly
    from fractions import Fraction
    if not semitones or not len(x):
        return x
    f = Fraction(2 ** (semitones / 12)).limit_denominator(200)
    y = resample_poly(_stretch(x, float(f)), f.denominator, f.numerator, axis=0).astype(np.float32)
    if len(y) < len(x):
        y = np.concatenate([y, np.zeros((len(x) - len(y), x.shape[1]), np.float32)])
    return y[:len(x)]
