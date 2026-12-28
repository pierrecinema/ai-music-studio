"""The drums of a club remix (services/club_remix.py), made by the app itself: every hit lies exactly on the grid the vocals were
laid out on, in the pattern of the chosen style, with an intro, breaks, build-ups and drops.

Why not by the music model: it hears the vocals and makes something around them, but it does not promise where its kick falls (owner,
27.12.2026: "does not sit on the beat, does not sound like a club"). Now it hears these drums with the vocals and adds bass and synths.
All sounds are calculated here, no samples.
"""
from __future__ import annotations

import numpy as np

# 16 steps per bar; the value is the level. "swing": how late every second 16th comes (part of a 16th)
_FOUR = {0: 1, 4: 1, 8: 1, 12: 1}
_BACK = {4: 1, 12: 1}
_OFF = {2: 1, 6: 1, 10: 1, 14: 1}
_16 = {i: (0.55 if i % 4 == 0 else 1.0 if i % 4 == 2 else 0.4) for i in range(16)}
KITS: dict[str, dict] = {
    "house": {"kick": _FOUR, "clap": _BACK, "open": _OFF, "closed": _16, "shaker": {i: 0.6 for i in range(1, 16, 2)}, "swing": 0.12, "tone": (52, 0.24, 1.6)},
    "tech house": {"kick": _FOUR, "clap": _BACK, "open": _OFF, "closed": _16, "perc": {3: 0.7, 6: 0.5, 11: 0.8, 14: 0.5}, "rim": {7: 0.6, 15: 0.5}, "swing": 0.14, "tone": (50, 0.22, 2.2)},
    "deep house": {"kick": _FOUR, "clap": {4: 0.8, 12: 0.8}, "open": {2: 0.7, 6: 0.7, 10: 0.7, 14: 0.7}, "shaker": _16, "rim": {3: 0.5, 10: 0.4}, "swing": 0.18, "tone": (48, 0.28, 1.2)},
    "afro house": {"kick": _FOUR, "clap": {12: 0.5}, "shaker": _16, "perc": {0: 0.5, 3: 0.9, 6: 0.8, 10: 0.9, 12: 0.5, 14: 0.7}, "tom": {7: 0.6, 11: 0.5, 15: 0.7}, "rim": {3: 0.5, 6: 0.5, 12: 0.5}, "swing": 0.10, "tone": (48, 0.26, 1.3)},
    "techno": {"kick": _FOUR, "clap": {4: 0.45, 12: 0.45}, "open": _OFF, "closed": _16, "rumble": {i: 1 for i in range(16) if i % 4}, "rim": {5: 0.5, 13: 0.5}, "swing": 0.0, "tone": (47, 0.26, 3.2)},
    "trance": {"kick": _FOUR, "clap": _BACK, "open": _OFF, "closed": _16, "swing": 0.0, "tone": (54, 0.22, 2.2)},
    "edm": {"kick": _FOUR, "clap": _BACK, "snare": _BACK, "open": _OFF, "swing": 0.0, "tone": (52, 0.28, 2.8)},
    "synthwave": {"kick": {0: 1, 8: 1}, "snare": _BACK, "closed": {i: 0.8 for i in range(0, 16, 2)}, "swing": 0.0, "tone": (55, 0.22, 1.6)},
    "drum and bass": {"kick": {0: 1, 10: 1}, "snare": _BACK, "ghost": {7: 0.3, 9: 0.3, 15: 0.35}, "closed": {i: (1 if i % 4 == 0 else 0.6) for i in range(0, 16, 2)}, "swing": 0.04, "tone": (55, 0.16, 2.0)},
    "reggaeton": {"kick": _FOUR, "snare": {3: 0.9, 6: 1, 11: 0.9, 14: 1}, "closed": {i: 0.6 for i in range(0, 16, 2)}, "swing": 0.0, "tone": (50, 0.26, 1.6)},
    "hip hop": {"kick": {0: 1, 7: 0.8, 10: 0.9}, "snare": _BACK, "closed": {i: 0.8 for i in range(0, 16, 2)}, "swing": 0.22, "tone": (50, 0.30, 1.8)},
    "lofi hip hop": {"kick": {0: 0.9, 7: 0.6, 10: 0.8}, "snare": {4: 0.7, 12: 0.7}, "closed": {i: 0.5 for i in range(0, 16, 2)}, "swing": 0.28, "tone": (50, 0.24, 1.0)},
    "progressive house": {"kick": _FOUR, "clap": _BACK, "open": _OFF, "closed": _16, "swing": 0.04, "tone": (50, 0.26, 1.8)},
    "melodic techno": {"kick": _FOUR, "clap": {12: 0.5}, "closed": _16, "open": {2: 0.6, 6: 0.6, 10: 0.6, 14: 0.6}, "rim": {3: 0.4, 11: 0.4}, "rumble": {i: 0.7 for i in range(16) if i % 4}, "swing": 0.0, "tone": (47, 0.28, 2.2)},
    "hard techno": {"kick": _FOUR, "clap": {4: 0.6, 12: 0.6}, "open": _OFF, "closed": _16, "rumble": {i: 1 for i in range(16) if i % 4}, "swing": 0.0, "tone": (52, 0.24, 6.0)},
    "disco": {"kick": _FOUR, "snare": _BACK, "open": _OFF, "closed": {i: 0.8 for i in range(0, 16, 2)}, "perc": {3: 0.5, 6: 0.5, 11: 0.5}, "swing": 0.04, "tone": (58, 0.18, 1.3)},
    "uk garage": {"kick": {0: 1, 10: 0.9}, "snare": _BACK, "closed": _16, "open": {6: 0.7, 14: 0.7}, "rim": {3: 0.5, 7: 0.6, 13: 0.5}, "swing": 0.32, "tone": (54, 0.18, 1.6)},
    "dubstep": {"kick": {0: 1, 6: 0.7}, "snare": {8: 1}, "ghost": {14: 0.4}, "closed": {i: 0.7 for i in range(0, 16, 2)}, "swing": 0.0, "tone": (48, 0.34, 3.0)},
    "amapiano": {"kick": _FOUR, "shaker": _16, "tom": {3: 0.9, 6: 1.0, 10: 0.8, 13: 0.9}, "rim": {4: 0.6, 12: 0.6}, "perc": {7: 0.5, 15: 0.5}, "swing": 0.2, "tone": (50, 0.22, 1.1)},
    "moombahton": {"kick": _FOUR, "snare": {3: 1, 6: 1, 11: 0.9, 14: 1}, "clap": {12: 0.5}, "closed": {i: 0.6 for i in range(0, 16, 2)}, "perc": {10: 0.6}, "swing": 0.0, "tone": (52, 0.26, 2.4)},
}
LEVEL = {"kick": 0.95, "clap": 0.42, "snare": 0.5, "ghost": 0.5, "open": 0.2, "closed": 0.11, "shaker": 0.09, "perc": 0.22, "tom": 0.24, "rim": 0.16, "rumble": 0.22}
GROUPS = {"Kick": ("kick", "rumble"), "Claps": ("clap", "snare", "ghost"), "Hi-Hats": ("closed", "open", "shaker"), "Percussion": ("perc", "tom", "rim"),
          "Effects": ("crash", "rise")}                                  # the drum tracks of a remix in the Studio
PAN = {"closed": 0.15, "shaker": -0.25, "perc": 0.3, "rim": -0.3, "tom": -0.15}
_SHORT = [(r"progressive ?house", "progressive house"), (r"melodic ?techno", "melodic techno"), (r"hard ?techno|hard ?style|schranz", "hard techno"), (r"amapiano", "amapiano"),
          (r"moombahton", "moombahton"), (r"dub ?step", "dubstep"), (r"(uk|2.?step) ?garage|\bukg\b", "uk garage"), (r"disco", "disco"),
          (r"tech ?house", "tech house"), (r"deep ?house", "deep house"), (r"afro", "afro house"), (r"\blo-?fi\b", "lofi hip hop"), (r"hip ?hop|\brap\b|\btrap\b", "hip hop"),
          (r"drum ?(and|&|n) ?bass|\bdnb\b|jungle", "drum and bass"), (r"reggaeton|dembow", "reggaeton"), (r"synth ?wave|retro ?wave", "synthwave"),
          (r"trance|\bgoa\b", "trance"), (r"techno|\brave\b|industrial", "techno"), (r"\bedm\b|big ?room|festival", "edm"), (r"house|garage", "house")]


def kit_for(prompt: str) -> str:
    """The style whose drums fit the user's words; a remix without a style is a house track."""
    import re
    return next((name for words, name in _SHORT if re.search(words, prompt or "", re.I)), "house")


# ── the sounds ────────────────────────────────────────────────────────────────

def _band(x: np.ndarray, sr: int, lo: float | None, hi: float | None) -> np.ndarray:
    from scipy.signal import butter, sosfilt
    if lo and hi:
        return sosfilt(butter(2, [lo, min(hi, sr * 0.45)], "band", fs=sr, output="sos"), x)
    return sosfilt(butter(2, lo or hi, "high" if lo else "low", fs=sr, output="sos"), x)


def sounds(sr: int, tone: tuple[float, float, float]) -> dict[str, np.ndarray]:
    """name → one hit (mono, peak 1). tone: (pitch of the kick in Hz, its length, how hard it is driven)"""
    rng = np.random.default_rng(3)
    t = lambda s: np.arange(int(s * sr)) / sr  # noqa: E731
    noise = lambda s: rng.normal(0, 1, int(s * sr))  # noqa: E731
    base, length, drive = tone
    out: dict[str, np.ndarray] = {}
    a = t(0.5)
    sweep = base * a + 2.6 * (1 - np.exp(-a * 38)) + 1.2 * (1 - np.exp(-a * 190))              # falls from a click to the low tone
    body = np.sin(2 * np.pi * sweep) * np.minimum(1, np.exp(-(a - length * 0.45) / (length * 0.32)))
    click = _band(noise(0.5), sr, 2500, 9000) * np.exp(-a * 420) * 0.35
    out["kick"] = np.tanh(drive * (body + click))
    a = t(0.28)
    bursts = sum(np.where(a >= d, np.exp(-(a - d) * 190), 0) for d in (0.0, 0.010, 0.021)) + np.where(a >= 0.03, np.exp(-(a - 0.03) * 22), 0) * 0.9
    out["clap"] = _band(noise(0.28), sr, 900, 5200) * bursts
    a = t(0.25)
    out["snare"] = 0.7 * np.sin(2 * np.pi * (185 * a + 0.8 * (1 - np.exp(-a * 60)))) * np.exp(-a * 24) + _band(noise(0.25), sr, 1500, 9500) * np.exp(-a * 20) * 0.6
    out["ghost"] = out["snare"][: int(0.12 * sr)]
    for name, s, fall in (("closed", 0.06, 75), ("open", 0.22, 14)):
        a = t(s)
        metal = sum(np.sign(np.sin(2 * np.pi * f * a)) for f in (3270, 4313, 5417, 6373, 7811, 8931)) / 6
        out[name] = _band(metal + 0.8 * noise(s), sr, 7000, None) * np.exp(-a * fall)
    a = t(0.07)
    out["shaker"] = _band(noise(0.07), sr, 5500, 12000) * np.sin(np.pi * np.minimum(1, a / 0.07)) ** 1.5
    a = t(0.22)
    out["perc"] = np.sin(2 * np.pi * (320 * a + 0.7 * (1 - np.exp(-a * 90)))) * np.exp(-a * 22) + _band(noise(0.22), sr, 1200, 4000) * np.exp(-a * 160) * 0.2
    out["tom"] = np.sin(2 * np.pi * (150 * a + 0.9 * (1 - np.exp(-a * 50)))) * np.exp(-a * 15)
    a = t(0.05)
    out["rim"] = (np.sin(2 * np.pi * 1700 * a) + 0.6 * np.sin(2 * np.pi * 2450 * a)) * np.exp(-a * 110)
    a = t(0.14)
    out["rumble"] = _band(np.sin(2 * np.pi * base * a) + 0.3 * noise(0.14), sr, None, 95) * np.sin(np.pi * a / 0.14)
    a = t(1.9)
    out["crash"] = _band(noise(1.9), sr, 3500, 15000) * np.exp(-a * 2.6)
    for name, x in out.items():
        fade = min(len(x), int(0.004 * sr))
        x[-fade:] *= np.linspace(1, 0, fade)
        out[name] = (x / (np.abs(x).max() + 1e-9)).astype(np.float32)
    return out


# ── the arrangement ───────────────────────────────────────────────────────────

def parts(sung: list[bool]) -> list[str]:
    """What the drums do in every bar: intro, main, break (no kick), build (the last bars before a drop), outro."""
    n = len(sung)
    first = next((i for i, s in enumerate(sung) if s), n)
    last = n - next((i for i, s in enumerate(reversed(sung)) if s), n)
    out = ["intro" if i < first else "outro" if i >= last else "main" for i in range(n)]
    i = first
    while i < last:                                                       # a longer stretch without singing in the middle is the break
        j = i
        while j < last and not sung[j]:
            j += 1
        if j - i >= 4:
            out[i:j] = ["break"] * (j - i)
        i = max(j, i + 1)
    since = 0
    for i in range(first, last):                                          # and after every 24 bars the kick rests for four
        since = 0 if out[i] == "break" else since + 1
        if since > 24 and i % 4 == 0 and last - i >= 12:
            out[i:i + 4] = ["break"] * 4
            since = 0
    for i in range(n - 1):
        if out[i] == "break" and out[i + 1] != "break":
            out[max(0, i - 1):i + 1] = ["build"] * (i + 1 - max(0, i - 1))
    return out


PLAYS = {"intro": ("kick", "closed", "shaker", "perc", "rim", "rumble", "snare"), "outro": ("kick", "closed", "shaker", "open", "perc", "rumble", "snare"),
         "break": ("shaker", "rim", "perc"), "build": ("shaker", "closed")}


def render(style: str, bpm: float, sung: list[bool], sr: int = 44100, group: str | None = None, through: bool = False) -> tuple[np.ndarray, list[float]]:
    """(the drums in stereo, the time of every kick in s). Beat 1 of the first bar lies at 0. group: only this one of GROUPS.
    through: they play in every bar, without breaks of their own (a remix has its own plan of where the break is)."""
    wanted = GROUPS[group] if group else None
    kit = KITS[style]
    hit = sounds(sr, kit["tone"])
    step = 15 / bpm
    bars = ["main"] * len(sung) if through else parts(sung)
    n = int(round(len(sung) * 16 * step * sr))
    out = np.zeros((n, 2), np.float32)
    kicks: list[float] = []

    def put(name: str, at: float, level: float, pan: float = 0.0) -> None:
        if wanted and name not in wanted:
            return
        a = int(round(at * sr))
        x = hit[name][: max(0, n - a)]
        out[a:a + len(x), 0] += x * level * min(1.0, 1 - pan)
        out[a:a + len(x), 1] += x * level * min(1.0, 1 + pan)
    for b, part in enumerate(bars):
        for name, steps in kit.items():
            if name in ("swing", "tone") or (part != "main" and name not in PLAYS[part]):
                continue
            for s, level in steps.items():
                if name == "kick" and part == "main" and s >= 12 and b % 8 == 7:       # a short breath before the next eight bars
                    continue
                at = (b * 16 + s + (kit["swing"] if s % 2 else 0)) * step
                put(name, at, LEVEL[name] * level, PAN.get(name, 0.0))
                if name == "kick":
                    kicks.append(at)
        if part == "main" and (b == 0 or bars[b - 1] != "main"):
            put("crash", b * 16 * step, 0.3)
        if part == "main" and b % 8 == 7:
            for s, level in ((13, 0.5), (14, 0.7), (15, 0.9)):
                put("snare", (b * 16 + s) * step, 0.3 * level)
        if part == "build":                                               # the snare roll gets faster and louder
            late = b + 1 < len(bars) and bars[b + 1] != "build"
            for s in range(0, 16, 1 if late else 2):
                put("snare", (b * 16 + s) * step, 0.10 + (0.2 * s / 16 if late else 0.05 * s / 16) + (0.08 if late else 0))
    rise = [i for i, p in enumerate(bars) if p == "build"]
    for i in [k for k in rise if k - 1 not in rise and (not wanted or "rise" in wanted)]:                      # and noise rises into the drop
        j = i
        while j + 1 in rise:
            j += 1
        a, b = int(i * 16 * step * sr), min(n, int((j + 1) * 16 * step * sr))
        x = np.random.default_rng(5).normal(0, 1, b - a)
        up = np.linspace(0, 1, b - a)
        noise = (_band(x, sr, 1500, 6000) * (1 - up) + _band(x, sr, 5000, 14000) * up) * up ** 2
        out[a:b] += (0.12 * noise / (np.abs(noise).max() + 1e-9))[:, None].astype(np.float32)
    return out, kicks


def duck(x: np.ndarray, sr: int, kicks: list[float], depth: float = 0.65, back: float = 0.24) -> np.ndarray:
    """The music makes room at every kick and comes back until the next beat: the pumping of club music, and the kick stays clear."""
    n = len(x)
    gain = np.ones(n, np.float32)
    m = int(back * sr)
    shape = (1 - depth * (1 - np.linspace(0, 1, m) ** 1.4)).astype(np.float32)
    for k in kicks:
        a = int(k * sr)
        if a < n:
            gain[a:a + m] = np.minimum(gain[a:a + m], shape[: n - a])
    soft = max(1, int(0.003 * sr))
    gain = np.convolve(np.pad(gain, (soft, soft), "edge"), np.ones(soft) / soft, "same")[soft:-soft]
    return x * gain[:, None].astype(np.float32)
