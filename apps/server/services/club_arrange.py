"""A remix is a track of its own (services/club_remix.py uses this).

Until 1.0.204 a remix with the original vocals was a drum loop, a bass and the whole song sung on top. The owner: "only a simple beat and
the vocals over it, no new creation and no arrangement". Now, like a producer does it:

  1. find the verse and the hook (chorus) of the song                                   → song_parts
  2. an arrangement of its own: intro, verse, build-up, drop, break, build-up, drop ...  → sections
  3. the music model plays a new track freely: only the words of the style, the tempo, the key and the order of the parts are given (until
     1.0.209 it played from a sketch made of the song, and every style came out alike)
  4. its beats are laid on the grid, its first "one" on bar 0                            → own_beats; is there a beat at all → groove
  5. the vocals go into it section by section: chopped in the build-up, the hook in the drop, wide in the break  → vocals
  6. levels by ear, not by the bass                                                      → voice_gain

Everything lies on one grid: bar 0 at 0 s, every bar `bar` seconds long.
"""
from __future__ import annotations

import numpy as np

BLOCK = 8                                   # bars: a phrase of dance music


# ── the song ──────────────────────────────────────────────────────────────────

def bar_loudness(x: np.ndarray, sr: int, bar: float) -> np.ndarray:
    """0 .. about 1 for every bar, 0 where next to nothing sounds"""
    n = max(1, int(np.ceil(len(x) / sr / bar - 0.05)))
    at = [int(round(k * bar * sr)) for k in range(n + 1)]
    level = np.array([np.sqrt(np.mean(x[a:b] ** 2)) if len(x[a:b]) else 0.0 for a, b in zip(at, at[1:])])
    top = float(np.percentile(level, 90)) or 1e-9
    return np.where(level > 0.12 * top, level / top, 0.0)


def likeness(x: np.ndarray, sr: int, bar: float, count: int) -> np.ndarray:
    """How much every block of eight bars sounds like every other one (1 = the same): words and melody that come back are the chorus."""
    import librosa
    mono = librosa.resample(x.mean(1).astype(np.float32), orig_sr=sr, target_sr=16000)
    size, prints = int(round(BLOCK * bar * 16000)), []
    for i in range(count):
        part = mono[i * size:(i + 1) * size]
        part = np.pad(part, (0, size - len(part)))
        f = librosa.feature.mfcc(y=part, sr=16000, n_mfcc=13, hop_length=512)
        prints.append((f - f.mean(1, keepdims=True)) / (f.std(1, keepdims=True) + 1e-6))
    return np.array([[float((a * b).mean()) for b in prints] for a in prints]).reshape(count, count)


def song_parts(sung: np.ndarray, like: np.ndarray) -> dict:
    """{"hooks": [(bar, bars)], "verses": [bar]}: the hook is what is sung strongly and comes back. In blocks of eight bars."""
    n = len(like)
    level = np.array([float(np.mean(sung[i * BLOCK:(i + 1) * BLOCK])) if len(sung[i * BLOCK:(i + 1) * BLOCK]) else 0.0 for i in range(n)])
    other = like - 9 * np.eye(n)
    back = np.clip(other.max(1), 0, 1) if n > 1 else np.zeros(n)
    strong = level * (0.3 + back)
    top = int(strong.argmax()) if n else 0
    size = 1
    if top + 1 < n and strong[top + 1] >= 0.6 * strong[top]:
        size = 2
    elif top > 0 and strong[top - 1] >= 0.6 * strong[top]:
        top, size = top - 1, 2
    hooks = [i for i in range(n - size + 1) if i == top or (abs(i - top) >= size and level[i] > 0.3 * level[top]
                                                            and float(np.mean([like[top + k, i + k] for k in range(size)])) > 0.5)]
    taken = {i + k for i in hooks for k in range(size)}
    verses = [i for i in range(n) if i not in taken and level[i] > 0.15 * max(level.max(), 1e-9)]
    return {"hooks": [(i * BLOCK, size * BLOCK) for i in hooks], "verses": [i * BLOCK for i in verses] or [hooks[0] * BLOCK]}


# ── the arrangement ───────────────────────────────────────────────────────────

def form(want: int) -> list[tuple[str, int]]:
    """(part, bars) of a club track of `want` bars (a multiple of four, at least eight)"""
    if want < 24:
        return [("build", 4), ("drop", want - 4)] if want >= 12 else [("drop", want)]
    if want < 32:
        return [("verse", 8), ("build", 4), ("drop", want - 12)]
    if want < 48:
        out = [["intro", 4], ["verse", 8], ["build", 4], ["drop", 16]]
        grow = [(0, 8), (1, 16), (3, 24)]
    elif want < 72:
        out = [["intro", 4], ["verse", 8], ["build", 4], ["drop", 8], ["break", 8], ["build", 4], ["drop", 12]]
        grow = [(3, 16), (6, 16), (0, 8), (1, 12), (4, 12)]
    else:
        out = [["intro", 8], ["verse", 8], ["build", 4], ["drop", 16], ["break", 8], ["build", 4], ["drop", 16], ["outro", 8]]
        while want - sum(n for _, n in out) >= 36:                         # another round: verse, break, build-up, drop
            out[-1:-1] = [["verse", 8], ["break", 8], ["build", 4], ["drop", 16]]
        grow = [(i, most) for part, most in (("verse", 16), ("drop", 24), ("break", 16), ("intro", 16), ("outro", 16)) for i, (p, _) in enumerate(out) if p == part]
    left = want - sum(n for _, n in out)
    while left > 0:
        moved = False
        for i, most in grow:
            if left > 0 and out[i][1] < most:
                step = min(8 if out[i][1] % 8 == 0 and most - out[i][1] >= 8 else 4, left)
                out[i][1] += step
                left -= step
                moved = True
        if not moved:
            out[-1][1] += left
            left = 0
    return [(p, n) for p, n in out]


def sections(want: int, parts: dict) -> list[dict]:
    """[{part, at, bars, song: the bar of the song for every four bars}]: the verses in their order, every drop with a hook"""
    hooks, verses = parts["hooks"], parts["verses"]
    fours = [v + k for v in verses for k in (0, 4)]
    out, at, v, h = [], 0, 0, 0
    for part, bars in form(want):
        hook, long = hooks[h % len(hooks)]
        if part == "verse":
            song = [fours[(v + k) % len(fours)] for k in range(bars // 4)]
            v += bars // 4
        elif part == "break":                                              # the second half of the hook that was heard last
            hook, long = hooks[(h - 1) % len(hooks)]
            song = [hook + (long // 2 + 4 * k) % long for k in range(bars // 4)]
        else:
            song = [hook + (4 * k) % long for k in range(bars // 4)]
            h += part == "drop"
        out.append({"part": part, "at": at, "bars": bars, "song": song})
        at += bars
    return out


# ── the sketch the music model plays from ─────────────────────────────────────

def _high(x: np.ndarray, sr: int, freq: float) -> np.ndarray:
    from scipy.signal import butter, sosfilt
    return sosfilt(butter(2, freq, "high", fs=sr, output="sos"), x, axis=0).astype(np.float32)


def _tones(x: np.ndarray, margin: float) -> np.ndarray:
    """what sounds on (chords, bass, melody), without the drums"""
    import librosa
    if len(x) < 4096:
        return x
    return np.stack([librosa.effects.harmonic(x[:, c], margin=margin) for c in range(x.shape[1])], 1).astype(np.float32)


def piece(x: np.ndarray, sr: int, bar: float, frm: float, bars: float, fade: float = 0.012) -> np.ndarray:
    """`bars` bars of `x` from bar `frm` on, always the full length, with soft ends"""
    a, n = int(round(frm * bar * sr)), int(round(bars * bar * sr))
    y = x[max(0, a):max(0, a) + n].astype(np.float32).copy()
    y = np.pad(y, ((0, n - len(y)), (0, 0)))
    f = min(int(fade * sr), n // 2)
    y[:f] *= np.linspace(0, 1, f, dtype=np.float32)[:, None]
    y[n - f:] *= np.linspace(1, 0, f, dtype=np.float32)[:, None]
    return y


def chords(music: np.ndarray, sr: int, bar: float, plan: list[dict]) -> np.ndarray:
    """The song's own chords laid out like the remix, without drums and bass: for a remix whose new music has none (see notes)"""
    out = []
    for s in plan:
        x = _high(_tones(np.concatenate([piece(music, sr, bar, b, 4) for b in s["song"]]), 2.0), sr, 200)
        if s["part"] == "build":
            x = x * np.linspace(0.6, 1, len(x), dtype=np.float32)[:, None]
            x[-int(bar / 4 * sr):] *= 0.05
        out.append(x * {"intro": 0.7, "outro": 0.7, "verse": 0.8}.get(s["part"], 1.0))
    total = int(round(sum(s["bars"] for s in plan) * bar * sr))
    y = np.concatenate(out)
    return np.pad(y, ((0, max(0, total - len(y))), (0, 0)))[:total]


LOOPS = {"minor": ("i iv VI VII", "iv VI i VII", "VI VII i i", "i VI iv v", "i VI III VII", "VI i VII iv", "i v VI VII", "i VII VI VII", "i III VII VI", "VI III VII i"),
         "major": ("I V vi IV", "vi IV I V", "I vi IV V", "IV V I I", "I IV vi V", "IV I V vi", "I iii IV V", "ii V I vi", "I V IV V", "vi iii IV V")}
TRIADS = {"i": (0, 3, 7), "III": (3, 7, 10), "iv": (5, 8, 0), "v": (7, 10, 2), "VI": (8, 0, 3), "VII": (10, 2, 5),
          "I": (0, 4, 7), "ii": (2, 5, 9), "iii": (4, 7, 11), "IV": (5, 9, 0), "V": (7, 11, 2), "vi": (9, 0, 4)}


def sung_notes(voice: np.ndarray, sr: int, bar: float, bars: int) -> np.ndarray:
    """(bars, 12): how much of each of the twelve notes is sung in every bar. Zeros where nobody sings"""
    import librosa
    y = librosa.resample(voice.mean(1).astype(np.float32), orig_sr=sr, target_sr=16000)
    out = np.zeros((bars, 12))
    if len(y) < 4096 or not np.abs(y).max():
        return out
    f0 = librosa.yin(y, fmin=75, fmax=800, sr=16000, frame_length=2048, hop_length=512)
    loud = librosa.feature.rms(y=y, frame_length=2048, hop_length=512)[0][: len(f0)]
    midi = librosa.hz_to_midi(f0[: len(loud)])
    calm = np.abs(np.diff(midi, append=midi[-1])) < 0.5                     # a held note, not a consonant or a slide
    for k in np.flatnonzero(calm & (loud > 0.1 * np.percentile(loud, 95))):
        b = int(k * 512 / 16000 / bar)
        if b < bars:
            out[b, int(round(midi[k])) % 12] += loud[k]
    return out


def new_chords(key: str | None, sung: np.ndarray) -> list[tuple[int, tuple[int, int, int]]] | None:
    """Four chords for four bars, [(root, its notes)], in the key of the song: of the usual ones those in which most of what is sung is a
    note of the chord. None when the key is not known."""
    from services.transcribe import KEY_NAMES
    name, _, mode = (key or "").partition(" ")
    if name not in KEY_NAMES or mode not in LOOPS:
        return None
    root = KEY_NAMES.index(name)
    chord = {c: tuple((root + n) % 12 for n in t) for c, t in TRIADS.items()}
    best = max(LOOPS[mode], key=lambda loop: sum(float(h[list(chord[loop.split()[b % 4]])].sum()) for b, h in enumerate(sung)))
    return [(chord[c][0], chord[c]) for c in best.split()]


def chord_sketch(loop: list[tuple[int, tuple[int, int, int]]], sr: int, bar: float, plan: list[dict]) -> np.ndarray:
    """The new chords as a plain sketch for the music model: held chords and a bass, with short stabs in the drops"""
    bars = sum(s["bars"] for s in plan)
    y = np.zeros(int(round(bars * bar * sr)), np.float32)

    def note(midi: int, at: float, seconds: float, level: float, harmonics: int) -> None:
        a = int(at * sr)
        t = np.arange(max(0, min(len(y), int((at + seconds) * sr)) - a)) / sr
        w = sum(np.sin(2 * np.pi * 440 * 2 ** ((midi - 69) / 12) * k * t * (1 + 0.0015 * (k % 2))) / k for k in range(1, harmonics))
        y[a:a + len(t)] += (level * w * np.minimum(1, t / 0.01) * np.minimum(1, np.clip(seconds - t, 0, None) / 0.05)).astype(np.float32)
    for s in plan:
        drop = s["part"] == "drop"
        for b in range(s["at"], s["at"] + s["bars"]):
            root, tones = loop[b % 4]
            for n in tones:
                note(60 + n, b * bar, bar, 0.05, 5)
                for eighth in (1.5, 3, 4.5, 7) if drop else ():
                    note(60 + n, (b + eighth / 8) * bar, bar / 10, 0.1, 8)
            for eighth in range(8):
                if eighth % 2 or not drop:
                    note(36 + root, (b + eighth / 8) * bar, bar / 10, 0.16 if drop else 0.07, 4)
    return np.repeat(y[:, None], 2, 1)


def notes(x: np.ndarray, sr: int) -> tuple[float, np.ndarray]:
    """(how clearly notes are heard, how much of each of the twelve). 0: only drums and noise, every note the same; a song with chords has
    0.2 to 0.5. A remix without chords sounds empty, and the vocals hang in the air (28.12.2026: 0.02 in the owner's first remix)."""
    import librosa
    from scipy.signal import butter, sosfiltfilt
    y = librosa.resample(x.mean(1).astype(np.float32), orig_sr=sr, target_sr=22050)
    y = sosfiltfilt(butter(6, 220, "high", fs=22050, output="sos"), y).astype(np.float32)
    count = np.zeros(12)
    size = 22050 * 15
    for a in np.linspace(0, max(0, len(y) - size), 6 if len(y) > 3 * size else 3):
        tones, _ = librosa.decompose.hpss(np.abs(librosa.stft(y[int(a):int(a) + size], n_fft=8192, hop_length=2048)), margin=(4, 1))
        pitch, level = librosa.piptrack(S=tones, sr=22050, n_fft=8192, fmin=220, fmax=2500, threshold=0.15)
        on = pitch > 0
        if on.any():
            count += np.bincount(np.round(librosa.hz_to_midi(pitch[on])).astype(int) % 12, weights=level[on], minlength=12)
    if count.sum() <= 0:
        return 0.0, count
    share = count / count.sum()
    some = share[share > 0]
    return float(1 + (some * np.log(some)).sum() / np.log(12)), share


WORDS = {"intro": "[Intro]", "verse": "[Verse]", "build": "[Build-Up]", "drop": "[Drop]", "break": "[Breakdown]", "outro": "[Outro]"}


def words(plan: list[dict]) -> str:
    """the form of the track, for the model"""
    return "\n\n".join(WORDS[s["part"]] for s in plan)


# ── the new music on the grid ─────────────────────────────────────────────────

def beat_positions(beats: np.ndarray, beat: float, seconds: float) -> np.ndarray | None:
    """Where the beats 0, 1, 2 ... of the plan really are in the new music. The model follows the sketch, but some hundredths of a second
    beside it. None when its beats do not lie near those of the plan."""
    t = np.asarray(beats, float)
    k = np.round(t / beat)
    off = t - k * beat
    near = np.abs(off) < 0.25 * beat
    count = int(np.ceil(seconds / beat)) + 2
    if near.sum() < 8 or near.mean() < 0.75:                                # by chance alone half of them lie near
        return None
    k, off = k[near], off[near]
    smooth = np.array([np.median(off[max(0, i - 4):i + 5]) for i in range(len(off))])
    return np.arange(count) * beat + np.interp(np.arange(count), k, smooth)


def groove(x: np.ndarray, sr: int, bar: float, at: int, bars: int, four: bool = True) -> tuple[bool, bool]:
    """(is there a kick, are there claps or hi-hats) in these bars. `x` lies on the grid. four: the style has a kick on every beat.

    Measured on 8 pieces of the music model (28.12.2026): a kick strikes at 110 to 400 Hz right on the beat (house 6 dB, disco 13, the kicks
    of the app 17 to 20 above the usual level there). A bass line that pumps does not (trance 1 to 3): the owner heard "only a break, no beat"."""
    from scipy.signal import butter, sosfiltfilt
    y = x[int(at * bar * sr):int((at + bars) * bar * sr)].mean(1)
    if len(y) < bar * sr:
        return False, False
    whole = float(np.sqrt(np.mean(y ** 2))) + 1e-9

    def usual(lo: float, hi: float, steps: int) -> np.ndarray:           # the bar as it is most of the time, in `steps` steps
        z = sosfiltfilt(butter(4, (lo, min(hi, 0.45 * sr)), "band", fs=sr, output="sos"), y) ** 2
        cut = np.linspace(0, bar * sr, steps + 1)
        rows = [[z[int(k * bar * sr + a):int(k * bar * sr + b)].mean() for a, b in zip(cut[:-1], cut[1:])] for k in range(int(len(y) / sr / bar + 0.01))]
        return np.sqrt(np.median(rows, 0)) + 1e-9
    depth = lambda u: 20 * np.log10(u.max() / np.percentile(u, 25))  # noqa: E731
    low = usual(35, 110, 64)
    strong = 20 * np.log10(np.sqrt(np.mean(low ** 2)) / whole) > -9
    kick = depth(low) > 8
    if four:
        def on_beat(lo: float, hi: float) -> np.ndarray:                 # one beat in 24 steps, from 60 ms before it
            z = sosfiltfilt(butter(2, (lo, hi), "band", fs=sr, output="sos"), y) ** 2
            q, w = bar / 4, max(1, int(bar / 96 * sr))
            rows = [[z[a:a + w].mean() for a in ((np.arange(24) * q / 24 + k * q - 0.06) * sr).astype(int)] for k in range(1, int(len(y) / sr / q) - 1)]
            return 10 * np.log10(np.median(rows, 0) + 1e-12)
        deep, strike = on_beat(35, 110), on_beat(110, 400)
        # house pieces with a kick the owner heard: 7 to 11 dB deep down. One with 3 to 4 was counted as well: "I hear no kick any more"
        kick = strike[2:5].max() - np.median(strike) > 4.5 and deep[2:7].max() - np.median(deep) > 5.5
    return bool(strong and kick), bool(depth(usual(1500, 14000, 64)) > 14)


def own_beats(beats: np.ndarray, one: int, beat: float, seconds: float) -> np.ndarray | None:
    """The same for music that keeps its own tempo (a little faster or slower than asked for): its beats in their order, from its first "one"
    on. None when it is too far from the tempo of the plan, or has no steady beat."""
    t = np.asarray(beats, float)
    if len(t) < 16:
        return None
    usual = float(np.median(np.diff(t)))
    if not 0.92 < usual / beat < 1.08:
        return None
    k = np.concatenate([[0], np.cumsum(np.maximum(1, np.round(np.diff(t) / usual)))])      # a beat that was not heard leaves a gap
    line = np.polyfit(k, t, 1)
    off = t - np.polyval(line, k)
    if np.median(np.abs(off)) > 0.1 * beat:
        return None
    smooth = np.array([np.median(off[max(0, i - 4):i + 5]) for i in range(len(off))])
    want = np.arange(int(np.ceil(seconds / beat)) + 2) + k[min(int(one), 3)]
    return np.polyval(line, want) + np.interp(want, k, smooth)


def tuning(x: np.ndarray, sr: int) -> float | None:
    """Cents above (or below) 440 Hz, None when that is not clear. The new music is always at 440: a song 25 cents lower sounds sour on it."""
    import librosa
    from scipy.signal import butter, sosfiltfilt
    y = librosa.resample(x.mean(1).astype(np.float32), orig_sr=sr, target_sr=22050)
    y = sosfiltfilt(butter(6, 220, "high", fs=22050, output="sos"), y).astype(np.float32)          # the kick has no pitch
    size, found = 22050 * 25, []
    for a in np.linspace(0.1, 0.8, 5) * max(0, len(y) - size):
        part = y[int(a):int(a) + size]
        if len(part) < 22050 * 5 or float(np.abs(part).max()) < 1e-3:
            continue
        spec, _ = librosa.decompose.hpss(librosa.stft(part, n_fft=8192, hop_length=2048), margin=(4, 1))
        found.append(100 * float(librosa.estimate_tuning(y=librosa.istft(spec, hop_length=2048), sr=22050)))
    if not found:
        return None
    ring = np.exp(2j * np.pi * np.array(found) / 100)
    middle = max(ring, key=lambda r: float(np.sum(np.cos(np.angle(ring / r)))))
    away = np.abs(np.angle(ring / middle)) / (2 * np.pi) * 100
    if (away < 10).sum() < max(1, 0.6 * len(found)):
        return None
    return float(np.angle(ring[away < 10].mean()) / (2 * np.pi) * 100)


# ── the vocals ────────────────────────────────────────────────────────────────

CHOPS = ((0, 1), (1, 1), (2, 0.5), (2.5, 0.5), (3, 0.25), (3.25, 0.25), (3.5, 0.25))      # (bar of the build-up, length): faster and faster, then silence


def vocals(voice: np.ndarray, sr: int, bar: float, plan: list[dict]) -> tuple[np.ndarray, np.ndarray]:
    """(the vocals, their room and echoes), both as long as the track"""
    from scipy.signal import fftconvolve
    total = int(round(sum(s["bars"] for s in plan) * bar * sr))
    dry, wet, throw = (np.zeros((total, 2), np.float32) for _ in range(3))

    def put(x: np.ndarray, at: float, level: float = 1.0, room: float = 0.12, echo: float = 0.0) -> None:
        a = int(round(at * bar * sr))
        x = x[: max(0, total - a)]
        dry[a:a + len(x)] += x * level
        wet[a:a + len(x)] += x * room
        if echo and len(x):                                                  # the last bar rings on
            b = max(0, len(x) - int(bar * sr))
            throw[a + b:a + len(x)] += x[b:] * echo
    drops = 0
    for s in plan:
        at, song = s["at"], s["song"]
        if s["part"] == "intro" and s["bars"] >= 8:                          # a first hint of the hook
            put(_high(piece(voice, sr, bar, song[0], 2), sr, 500), at + s["bars"] - 4, 0.3, 0.5)
            put(_high(piece(voice, sr, bar, song[0], 2), sr, 350), at + s["bars"] - 2, 0.4, 0.5)
        elif s["part"] == "verse":
            for i, b in enumerate(song):
                put(piece(voice, sr, bar, b, 4), at + 4 * i, 0.95, 0.12, 0.4)
        elif s["part"] == "build":
            one = piece(voice, sr, bar, song[0], 1)
            for where, long in CHOPS:
                cut = one[: int(long * bar * sr)].copy()
                f = min(len(cut) // 2, int(0.006 * sr))
                cut[len(cut) - f:] *= np.linspace(1, 0, f, dtype=np.float32)[:, None]
                put(_high(cut, sr, 200 + 500 * where), at + s["bars"] - 4 + where, 0.8, 0.25)
        elif s["part"] == "break":
            for i, b in enumerate(song):
                put(piece(voice, sr, bar, b, 4), at + 4 * i, 0.95, 0.42, 0.4)
        elif s["part"] == "drop":
            drops += 1
            for i, b in enumerate(song):
                if drops > 1 and i % 4 == 2:                                 # later drops: one line, the music answers
                    put(piece(voice, sr, bar, b, 1), at + 4 * i, 1.0, 0.12, 0.6)
                    put(piece(voice, sr, bar, b, 1), at + 4 * i + 2, 1.0, 0.12, 0.6)
                else:
                    put(piece(voice, sr, bar, b, 4), at + 4 * i, 1.0, 0.12, 0.35)
        elif s["part"] == "outro":
            put(_high(piece(voice, sr, bar, song[0], 1), sr, 350), at, 0.5, 0.5, 0.6)
    n = int(1.7 * sr)
    room = np.random.default_rng(2).normal(0, 1, (n, 2)).astype(np.float32) * np.exp(-np.arange(n) / sr * 4.2)[:, None]
    room = _high(room, sr, 350)
    room /= np.sqrt((room ** 2).sum(0))
    out = np.stack([fftconvolve(wet[:, c], room[:, c])[:total] for c in (0, 1)], 1).astype(np.float32)
    step, throw = int(0.75 * bar / 4 * sr), _high(throw, sr, 400).mean(1)
    for k in range(1, 6):                                                    # a dotted eighth, left and right in turn
        if k * step < total:
            out[k * step:, k % 2] += throw[: total - k * step] * 0.55 ** k * 1.3
    return dry, out


# ── levels ────────────────────────────────────────────────────────────────────

def _as_heard(x: np.ndarray, sr: int) -> np.ndarray:
    """mono, weighted like the ear (ITU-R BS.1770; the numbers are made for 48 kHz and close enough at 44.1)"""
    from scipy.signal import lfilter
    y = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], x.mean(1))
    return lfilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621], y)


def _power(x: np.ndarray, sr: int) -> np.ndarray:
    w = int(0.4 * sr)
    n = max(1, len(x) // w)
    return (np.pad(x, (0, max(0, w - len(x))))[: n * w].reshape(n, w) ** 2).mean(1) + 1e-12


def _presence(x: np.ndarray, sr: int) -> np.ndarray:
    from scipy.signal import butter, sosfilt
    return sosfilt(butter(2, [300, 5000], "band", fs=sr, output="sos"), x.mean(1))


def voice_gain(voice: np.ndarray, music: np.ndarray, sr: int) -> float:
    """How loud the vocals go onto the music: 7 dB below it as the ear hears both, and where words are heard (300 Hz to 5 kHz) at least
    1.5 dB below it (3 dB more until 1.0.208: "rather too loud in every version", the owner). Until 1.0.204 both were set by plain level, which is mostly bass: the vocals ended up 13 to 15 dB above the music."""
    v, m = _power(_as_heard(voice, sr), sr), _power(_as_heard(music, sr), sr)
    on = (v > 0.1 * np.percentile(v[v > 1e-11], 95) if (v > 1e-11).any() else v < 0) & (m > 0.25 * np.percentile(m, 90))
    if not on.any():
        return 1.0
    vp, mp = _power(_presence(voice, sr), sr), _power(_presence(music, sr), sr)
    loud = -7 - 10 * np.log10(v[on].mean() / m[on].mean())
    clear = -1.5 - 10 * np.log10(vp[on].mean() / mp[on].mean())
    return float(10 ** (min(loud, clear) / 20))


def make_room(music: np.ndarray, voice: np.ndarray, sr: int) -> np.ndarray:
    """the music steps back a little where words are heard, while they are sung"""
    from scipy.signal import butter, sosfilt
    env = np.sqrt(np.maximum(0, sosfilt(butter(1, 6, "low", fs=sr, output="sos"), voice.mean(1) ** 2)))
    some = env[env > 1e-4]
    if not len(some):
        return music
    env = np.minimum(1, env / np.percentile(some, 90))[:, None].astype(np.float32)
    middle = sosfilt(butter(2, [300, 5000], "band", fs=sr, output="sos"), music, axis=0).astype(np.float32)
    return music - middle * (0.22 * env)


def contrast(pieces: list[np.ndarray], sr: int, bar: float, plan: list[dict]) -> list[np.ndarray]:
    """The parts of the track told apart: the bass goes out in every break and build-up and is back with the drop, just before the drop it
    is nearly silent for a moment, and the first half of the intro has no bass (room to mix it in). The music model plays nearly everything
    at full power: in the owner's remixes of 1.1.2027 the intro was only 1.5 dB softer than the drop. With this he found his own much better.
    Every piece gets the same, so that they still add up to the remix."""
    from scipy.signal import butter, sosfiltfilt
    total = max(len(x) for x in pieces)
    some, more, gain = (np.zeros(total, np.float32), np.zeros(total, np.float32), np.ones(total, np.float32))
    for s in plan:
        a, b = int(s["at"] * bar * sr), min(total, int((s["at"] + s["bars"]) * bar * sr))
        t = np.linspace(0, 1, max(0, b - a), dtype=np.float32)
        if s["part"] == "intro":
            some[a:a + len(t) // 2] = 1
        elif s["part"] == "verse":
            gain[a:b] = 10 ** (-1.5 / 20)
        elif s["part"] == "break":
            some[a:b], gain[a:b] = 1, 10 ** (-2 / 20)
        elif s["part"] == "build":
            some[a:b], more[a:b], gain[a:b] = 1 - t, t, 10 ** ((2 * t - 2) / 20)
            gain[max(a, b - int(bar / 4 * sr)):b] *= 0.25
    k = max(1, int(0.01 * sr))                                              # no clicks: every change takes 10 ms
    some, more, gain = (np.convolve(np.pad(x, k, mode="edge"), np.ones(k, np.float32) / k, "same")[k:-k][:, None] for x in (some, more, gain))
    out = []
    for x in pieces:
        low, lower = (sosfiltfilt(butter(2, f, "high", fs=sr, output="sos"), x, axis=0).astype(np.float32) for f in (160, 450))
        n = len(x)
        out.append((x * (1 - some[:n] - more[:n]) + low * some[:n] + lower * more[:n]) * gain[:n])
    return out


# ── the new music in its tracks ──────────────────────────────────────────────

def whole(stems: dict[str, np.ndarray], music: np.ndarray) -> dict[str, np.ndarray]:
    """What the separation lost (10 to 13 dB below the music) goes back to the tracks, to each what sounds like it: together they are the
    music again. In short pieces, a long song would need gigabytes."""
    n, hop = 4096, 1024
    window = np.hanning(n + 1)[:n].astype(np.float32)[:, None]
    names = list(stems)
    rest = music - sum(stems.values())
    out = {k: v.copy() for k, v in stems.items()}
    pad = lambda x: np.pad(x, ((n, n + hop), (0, 0)))  # noqa: E731
    lost, parts, add = pad(rest), [pad(stems[k]) for k in names], [np.zeros((len(music) + 2 * n + hop, music.shape[1]), np.float32) for _ in names]
    for at in range(0, len(lost) - n + 1, hop):
        r = lost[at:at + n]
        if not r.any():
            continue
        size = [np.abs(np.fft.rfft(p[at:at + n] * window, axis=0)) + 1e-9 for p in parts]
        spec, total = np.fft.rfft(r * window, axis=0), sum(size)
        for a, s in zip(add, size):
            a[at:at + n] += (np.fft.irfft(spec * (s / total), n, axis=0) * window / 1.5).astype(np.float32)
    for k, a in zip(names, add):
        out[k] += a[n:n + len(music)]
    return out


def loudness_gain(x: np.ndarray, sr: int, target: float = 0.25) -> float:
    """brings the loud parts to a club level that still leaves room for the kick"""
    return target / float(np.sqrt(np.percentile(_power(_as_heard(x, sr), sr), 90)))
