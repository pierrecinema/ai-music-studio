"""The typical instruments of a style, played with the chords of the song: the running arpeggio and the wide pads of melodic techno, the piano
of house, the wide saws of trance. They go into the sketch the music model plays from (services/club_arrange.py): words alone are not enough,
the owner's "melodic techno" remix did not sound like it (28.12.2026)."""
from __future__ import annotations

import numpy as np

MAJ, MIN = (0, 4, 7), (0, 3, 7)
_16 = tuple(range(16))
_OFFBEAT = (2, 6, 10, 14)
_ROLL = tuple(i for i in _16 if i % 4)                                    # every sixteenth but the kick

# style → (instrument, steps in the bar, how loud, more). arp: which notes it runs through (0 = root, 1 = third, 2 = fifth, 3 = octave ...)
PLAYED: dict[str, list[tuple]] = {
    "tech house": [("bass", (3, 6, 7, 10, 14), 0.7, {}), ("stab", (3, 6, 11), 0.55, {}), ("pad", (0,), 0.2, {})],
    "deep house": [("bass", (0, 3, 6, 10, 13), 0.7, {}), ("epiano", (3, 6, 11, 14), 0.7, {}), ("pad", (0,), 0.35, {})],
    "afro house": [("bass", (0, 6, 10), 0.7, {}), ("pluck", (0, 3, 6, 8, 11, 14), 0.6, {"run": (3, 2, 4, 3, 1, 2)}), ("pad", (0,), 0.3, {})],
    "progressive house": [("bass", _ROLL, 0.6, {}), ("pluck", (0, 3, 6, 9, 12, 14), 0.6, {"run": (3, 5, 4, 3, 2, 4)}), ("saws", (0,), 0.45, {})],
    "house": [("bass", (2, 5, 6, 10, 13, 14), 0.7, {}), ("piano", (0, 3, 6, 10, 12), 0.75, {}), ("pad", (0,), 0.2, {})],
    "melodic techno": [("bass", _ROLL, 0.7, {}), ("arp", _16, 0.75, {"run": (0, 3, 2, 4, 3, 5, 2, 4, 0, 3, 2, 5, 4, 3, 1, 2), "deep": True}), ("pad", (0,), 0.6, {"deep": True})],
    "hard techno": [("bass", _ROLL, 0.6, {}), ("acid", _16, 0.8, {"run": (0, 0, 3, 0, 1, 0, 3, 2, 0, 0, 3, 0, 4, 3, 0, 1)})],
    "techno": [("bass", _ROLL, 0.6, {}), ("arp", (0, 3, 6, 8, 11, 14), 0.6, {"run": (0, 0, 1, 0, 0, 2), "deep": True}), ("pad", (0,), 0.2, {"deep": True})],
    "trance": [("bass", _OFFBEAT, 0.7, {}), ("saws", (0, 3, 6, 8, 11, 14), 0.7, {}), ("arp", _16, 0.5, {"run": (3, 4, 5, 3, 4, 5, 3, 4, 5, 6, 5, 4, 3, 4, 5, 4)})],
    "edm": [("bass", _OFFBEAT, 0.6, {}), ("saws", (0, 3, 6, 10, 12, 14), 0.85, {})],
    "drum and bass": [("reese", (0, 6, 10), 0.8, {}), ("pad", (0,), 0.5, {})],
    "dubstep": [("reese", (0, 3, 6, 8, 11, 12), 0.9, {}), ("pad", (0,), 0.3, {})],
    "uk garage": [("bass", (0, 3, 7, 10, 13), 0.75, {}), ("organ", (2, 5, 8, 11, 14), 0.7, {})],
    "disco": [("bass", (0, 2, 4, 6, 8, 10, 12, 14), 0.7, {"octaves": True}), ("piano", (2, 6, 10, 14), 0.5, {}), ("saws", (0,), 0.35, {})],
    "amapiano": [("log", (3, 6, 10, 11, 14), 0.9, {}), ("epiano", (0, 6, 11), 0.6, {}), ("pad", (0,), 0.4, {})],
    "moombahton": [("bass", (0, 3, 6, 8, 11, 14), 0.75, {}), ("saws", (3, 6, 11, 14), 0.7, {})],
    "reggaeton": [("bass", (0, 3, 6, 8, 11, 14), 0.75, {}), ("pluck", (0, 3, 6, 8, 11, 14), 0.6, {"run": (3, 4, 5, 4, 3, 2)})],
    "lofi hip hop": [("bass", (0, 7, 10), 0.7, {}), ("epiano", (0, 7, 11), 0.8, {})],
    "hip hop": [("bass", (0, 7, 10), 0.8, {}), ("piano", (0, 6, 10), 0.5, {})],
    "synthwave": [("bass", (0, 2, 4, 6, 8, 10, 12, 14), 0.7, {}), ("arp", _16, 0.45, {"run": (0, 2, 3, 5, 3, 2, 0, 2, 3, 5, 6, 5, 3, 2, 3, 2)}), ("saws", (0,), 0.5, {})],
}
_LOW = ("bass", "reese", "log")
# how loud the low, the running and the lying instruments are in each part
_IN_PART = {"intro": (0.0, 0.5, 0.6), "verse": (0.8, 0.5, 0.7), "build": (0.0, 1.0, 1.0), "drop": (1.0, 1.0, 0.8), "break": (0.0, 0.9, 1.3), "outro": (0.6, 0.6, 0.5)}


def chords(music: np.ndarray, sr: int, bar: float, count: int, key: str | None = None) -> list[tuple[int, str]]:
    """(root 0..11, major | minor) of every two bars, as a list of `count` bars. A chord stays as long as no other one fits clearly better."""
    import librosa
    from scipy.signal import butter, sosfiltfilt
    y = librosa.resample(music.mean(1).astype(np.float32), orig_sr=sr, target_sr=11025)
    y = sosfiltfilt(butter(4, 110, "high", fs=11025, output="sos"), y).astype(np.float32)
    tones, _ = librosa.decompose.hpss(np.abs(librosa.stft(y, n_fft=4096, hop_length=1024)), margin=(3, 1))
    c = librosa.feature.chroma_stft(S=tones ** 2, sr=11025, n_fft=4096, hop_length=1024, tuning=0.0, norm=None)
    names = [(r, m) for r in range(12) for m in ("major", "minor")]
    shape = np.zeros((24, 12))
    for i, (r, m) in enumerate(names):
        for k, w in zip(MAJ if m == "major" else MIN, (1.0, 0.8, 0.9)):
            shape[i, (r + k) % 12] = w
    shape /= np.linalg.norm(shape, axis=1, keepdims=True)
    home = np.zeros(24)
    if key:                                                              # chords of the key are more likely
        root, mode = _key(key)
        scale = {(root + k) % 12 for k in ((0, 2, 4, 5, 7, 9, 11) if mode == "major" else (0, 2, 3, 5, 7, 8, 10))}
        home = np.array([0.0 if {(r + k) % 12 for k in (MAJ if m == "major" else MIN)} <= scale else -0.25 for r, m in names])
        home[names.index((root, mode))] += 0.05
    pairs = max(1, (count + 1) // 2)
    fits = np.zeros((pairs, 24))
    for p in range(pairs):
        a, b = (int(round(x * bar * 11025 / 1024)) for x in (2 * p, 2 * p + 2))
        v = np.sqrt(c[:, a:max(b, a + 1)].sum(1)) if a < c.shape[1] else np.zeros(12)
        fits[p] = shape @ (v / (np.linalg.norm(v) or 1)) + home
    best, back = fits[0].copy(), np.zeros((pairs, 24), int)
    for p in range(1, pairs):
        stay = best[None, :] - 0.08 * (1 - np.eye(24))
        back[p] = stay.argmax(1)
        best = fits[p] + stay.max(1)
    path = [int(best.argmax())]
    for p in range(pairs - 1, 0, -1):
        path.append(int(back[p][path[-1]]))
    return [names[i] for i in reversed(path) for _ in range(2)][:count]


def _key(name: str) -> tuple[int, str]:
    note, _, mode = name.partition(" ")
    root = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}[note[0].upper()] + {"#": 1, "♯": 1, "b": -1, "♭": -1}.get(note[1:2], 0)
    return root % 12, "minor" if mode.strip().lower().startswith("min") else "major"


def _saw(freq: float, t: np.ndarray, voices: int, spread: float, sr: int, rng: np.random.Generator, hz: float) -> np.ndarray:
    """detuned saws up to a good octave above `hz`, where the filter takes the rest away anyway"""
    out = np.zeros(len(t))
    top = max(1, min(40, int(min(0.42 * sr, 2.5 * hz) / freq)))
    for d in (np.linspace(-spread, spread, voices) if voices > 1 else (0.0,)):
        f, p = freq * 2 ** (d / 1200), rng.uniform(0, 1)
        out += sum(np.sin(2 * np.pi * k * (f * t + p)) / k for k in range(1, top + 1))
    return out / voices


def _note(kind: str, midi: int, seconds: float, sr: int, bright: float) -> np.ndarray:
    """one note, stereo, about as loud in every instrument"""
    from scipy.signal import butter, sosfilt
    f = 440 * 2 ** ((midi - 69) / 12)
    t = np.arange(int(seconds * sr)) / sr
    low = lambda x, hz: sosfilt(butter(2, min(hz, 0.45 * sr), fs=sr, output="sos"), x)  # noqa: E731
    sides = []
    for side in (0, 1):
        rng = np.random.default_rng(midi * 2 + side)
        if kind == "pad":
            x = low(_saw(f, t, 3, 12, sr, rng, 500 + 1800 * bright), 500 + 1800 * bright) * np.minimum(1, t / 0.25)
        elif kind == "saws":
            x = low(_saw(f, t, 5, 18, sr, rng, 1500 + 6000 * bright), 1500 + 6000 * bright) * np.minimum(1, t / 0.01)
        elif kind in ("arp", "acid"):
            raw = _saw(f, t, 2 if kind == "arp" else 1, 6, sr, np.random.default_rng(midi), 1800 + 5000 * bright)
            fall = np.exp(-t * (11 if kind == "arp" else 16))
            x = (low(raw, 500 + 500 * bright) * (1 - fall) + low(raw, 1800 + 5000 * bright) * fall) * np.exp(-t * 7)
            x = np.tanh(3 * x) if kind == "acid" else x
        elif kind == "stab":
            x = low(_saw(f, t, 3, 10, sr, rng, 1200 + 3500 * bright), 1200 + 3500 * bright) * np.exp(-t * 14)
        elif kind == "pluck":
            x = (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * 4 * f * t) * np.exp(-t * 25) + 0.25 * np.sin(2 * np.pi * 2 * f * t)) * np.exp(-t * 9)
        elif kind == "epiano":
            x = np.sin(2 * np.pi * f * t + 1.4 * np.exp(-t * 6) * np.sin(2 * np.pi * f * t)) * np.exp(-t * 2.5)
        elif kind == "piano":
            x = sum(np.sin(2 * np.pi * k * f * t * (1 + 0.0004 * k * k)) / k ** 1.2 * np.exp(-t * (2 + 1.2 * k)) for k in range(1, 9) if k * f < 0.42 * sr)
        elif kind == "organ":
            x = sum(np.sin(2 * np.pi * k * f * t) * w for k, w in ((1, 1), (2, 0.7), (3, 0.5), (4, 0.3))) * np.exp(-t * 5)
        elif kind == "reese":
            x = low(_saw(f, t, 3, 22, sr, np.random.default_rng(midi), 500 + 700 * bright), 500 + 700 * bright)
        elif kind == "log":
            x = np.tanh(2 * np.sin(2 * np.pi * (f * t + 0.6 * (1 - np.exp(-t * 40))))) * np.exp(-t * 5)
        else:
            x = low(_saw(f, t, 1, 0, sr, np.random.default_rng(midi), 280 + 500 * bright), 280 + 500 * bright) * np.exp(-t * 4) + 0.6 * np.sin(2 * np.pi * f * t) * np.exp(-t * 4)
        sides.append(x)
    x = np.stack(sides, 1).astype(np.float32)
    end = min(len(x), int((0.15 if kind in ("pad", "saws") and seconds > 0.5 else 0.01) * sr))
    x[-end:] *= np.linspace(1, 0, end, dtype=np.float32)[:, None]
    return x / (np.sqrt(np.mean(x[: int(0.12 * sr) + 1] ** 2)) + 1e-6) if kind != "pad" else x / (np.sqrt(np.mean(x ** 2)) + 1e-6)


def play(style: str, plan: list[dict], song: list[tuple[int, str]], bar: float, sr: int, power: int = 60) -> np.ndarray:
    """The instruments of the style for the whole remix. `song`: the chord of every bar of the song (`chords`)."""
    total = int(round(sum(s["bars"] for s in plan) * bar * sr))
    out = np.zeros((total, 2), np.float32)
    known: dict[tuple, np.ndarray] = {}

    def put(kind: str, midi: int, at: float, seconds: float, level: float, bright: float) -> None:
        which = (kind, midi, round(seconds, 3), round(bright, 1))
        if which not in known:
            known[which] = _note(kind, midi, seconds, sr, round(bright, 1))
        a = int(round(at * sr))
        x = known[which][: max(0, total - a)]
        out[a:a + len(x)] += x * level
    step = bar / 16
    for s in plan:
        low, run, lie = _IN_PART[s["part"]]
        for b in range(s["bars"]):
            first = s["song"][min(b // 4, len(s["song"]) - 1)] + b % 4
            root, mode = song[min(first, len(song) - 1)] if song else (9, "minor")
            third = 4 if mode == "major" else 3
            way = b / max(1, s["bars"] - 1)
            bright = {"build": 0.2 + 0.7 * way, "drop": 0.6 + 0.004 * power, "break": 0.3 + 0.3 * way}.get(s["part"], 0.3)
            notes = sorted(52 + (root + k - 52) % 12 for k in (0, third, 7))            # the chord between E3 and D#4, the closest way to play it
            ladder = [57 + (root - 57) % 12 + 12 * o + k for o in range(3) for k in (0, third, 7)]
            for kind, steps, level, more in PLAYED[style]:
                loud = level * 0.1 * (low if kind in _LOW else lie if len(steps) == 1 else run)
                if loud <= 0:
                    continue
                at = (s["at"] + b) * bar
                down, light = (12, 0.6 * bright) if more.get("deep") else (0, bright)      # dark styles: an octave lower and duller
                for i, k in enumerate(steps):
                    until = (steps[i + 1] if i + 1 < len(steps) else 16) - k
                    if kind in _LOW:
                        deep = 28 + (root - 28) % 12 + (12 if more.get("octaves") and i % 2 else 0)
                        put(kind, deep, at + k * step, until * step, loud * 1.2, bright)
                    elif "run" in more:
                        put(kind, ladder[more["run"][i % len(more["run"])]] - down, at + k * step, max(2, until) * step, loud, light)
                    else:
                        for n in notes + ([notes[0] + 12] if kind in ("piano", "saws") else []):
                            put(kind, n + (12 if kind in ("stab", "organ") else 0), at + k * step, until * step if kind != "stab" else 2 * step, loud * 0.6, light)
    return out


def space(x: np.ndarray, sr: int, bar: float, wet: float = 0.35) -> np.ndarray:
    """room and echoes on the beat (a dotted eighth, left and right in turn): a dry synthesizer sounds like a toy"""
    from scipy.signal import butter, fftconvolve, sosfilt
    send = sosfilt(butter(2, 300, "high", fs=sr, output="sos"), x, axis=0).astype(np.float32)
    n = int(2.4 * sr)
    room = np.random.default_rng(4).normal(0, 1, (n, 2)).astype(np.float32) * np.exp(-np.arange(n) / sr * 3.0)[:, None]
    room = sosfilt(butter(2, [350, 6000], "band", fs=sr, output="sos"), room, axis=0)
    room /= np.sqrt((room ** 2).sum(0))
    out = np.stack([fftconvolve(send[:, c], room[:, c])[: len(x)] for c in (0, 1)], 1) * wet
    step, mono = int(0.75 * bar / 4 * sr), send.mean(1)
    for k in range(1, 5):
        if k * step < len(x):
            out[k * step:, k % 2] += mono[: len(x) - k * step] * wet * 0.55 ** (k - 1)
    return x + out.astype(np.float32)
