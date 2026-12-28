"""A remix is a track of its own (services/club_remix.py uses this).

Until 1.0.204 a remix with the original vocals was a drum loop, a bass and the whole song sung on top. The owner: "only a simple beat and
the vocals over it, no new creation and no arrangement". Now, like a producer does it:

  1. find the verse and the hook (chorus) of the song                                   → song_parts
  2. an arrangement of its own: intro, verse, build-up, drop, break, build-up, drop ...  → sections
  3. a sketch of it from the song's own music (chords only where a club track has no drums, the drums of the style elsewhere) → sketch
  4. the music model plays this sketch anew in the style (task "cover"): chords and form fit the vocals because they come from the song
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


def four_on_the_floor(music: np.ndarray, sr: int, bar: float) -> bool:
    """Does the song have a kick on every beat, like the club styles? Then its own drums may stay in the drops."""
    from scipy.signal import butter, sosfilt
    low = np.abs(sosfilt(butter(4, [40, 130], "band", fs=sr, output="sos"), music.mean(1)))
    w = int(bar / 16 * sr)
    n = len(low) // w // 16 * 16
    if n < 128:
        return False
    steps = low[: n * w].reshape(-1, w).mean(1).reshape(-1, 16)
    steps = steps[steps.mean(1) > 0.5 * steps.mean()].mean(0)
    on = steps[0::4]
    return bool(on.min() > 0.7 * on.max() and on.mean() > 1.3 * steps[2::4].mean())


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


def sketch(music: np.ndarray, sr: int, bar: float, plan: list[dict], drums: np.ndarray, own_drums: bool = False) -> np.ndarray:
    """`music`: the song without its vocals, on the grid. `drums`: the drums of the style, at least as long as the longest part.
    own_drums: the drums of the song fit the style (both four-on-the-floor) and may stay in the drops."""
    total = int(round(sum(s["bars"] for s in plan) * bar * sr))
    out = np.zeros((total, 2), np.float32)
    peak = float(np.percentile(np.abs(music), 99.9)) or 1.0
    music = music * (0.8 / peak)
    for s in plan:
        x = np.concatenate([piece(music, sr, bar, b, 4) for b in s["song"]])
        d = drums[: len(x)] * 0.6
        d = np.pad(d, ((0, len(x) - len(d)), (0, 0)))
        ramp = np.linspace(0, 1, len(x), dtype=np.float32)[:, None]
        if s["part"] in ("intro", "break", "build", "outro"):
            x = _high(_tones(x, 2.0), sr, 160) * 1.3
        elif not own_drums:
            x = _tones(x, 1.0)
        if s["part"] in ("intro", "outro"):
            y = 0.6 * x + 0.8 * d
        elif s["part"] == "verse":
            y = 0.7 * x + 0.9 * d
        elif s["part"] == "drop":
            y = 0.85 * x + d
        elif s["part"] == "build":
            y = x * (0.5 + 0.5 * ramp) + _high(d, sr, 300) * (0.2 + 0.8 * ramp)
            y[-int(bar / 4 * sr):] *= 0.05                                  # one beat of silence before the drop
        else:
            y = x
        a = int(round(s["at"] * bar * sr))
        y = y[: total - a]
        out[a:a + len(y)] += y
    top = float(np.abs(out).max())
    return out * (0.9 / top) if top > 0 else out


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


def groove(x: np.ndarray, sr: int, bar: float, plan: list[dict]) -> tuple[float, float]:
    """How far the beat stands out in the drops, in dB: (kick, claps and hi-hats). `x` lies on the grid. The owner heard "only pads, no beats"
    at 3 to 5 dB for the kick, and a real house and drum and bass groove at 11 (28.12.2026)."""
    from scipy.signal import butter, sosfiltfilt
    found = []
    for lo, hi in ((35, 110), (1500, 14000)):
        y = sosfiltfilt(butter(4, (lo, min(hi, 0.45 * sr)), "band", fs=sr, output="sos"), x.mean(1)) ** 2
        bars = []
        for s in plan:
            for b in range(s["at"], s["at"] + s["bars"]) if s["part"] == "drop" else ():
                cut = np.linspace(b * bar * sr, (b + 1) * bar * sr, 65).astype(int)
                if cut[-1] <= len(y):
                    bars.append([y[i:j].mean() for i, j in zip(cut[:-1], cut[1:])])
        usual = np.sqrt(np.median(bars, 0)) if bars else np.zeros(64)                          # the bar as it is most of the time
        found.append(float(20 * np.log10((usual.max() + 1e-7) / (np.percentile(usual, 25) + 1e-7))))
    return found[0], found[1]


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


def shape(music: np.ndarray, sr: int, bar: float, plan: list[dict]) -> np.ndarray:
    """The new music follows the plan: no drums and no bass in the break, less and less bass in the build-up and a beat of silence before the
    drop. The model often plays straight through (28.12.2026: the bass of the owner's second remix never stopped)."""
    out = music.copy()
    soft = int(0.01 * sr)
    for s in plan:
        if s["part"] not in ("break", "build"):
            continue
        a, b = (int(round(k * bar * sr)) for k in (s["at"], s["at"] + s["bars"]))
        x = music[a:b]
        if len(x) < 4 * soft:
            continue
        if s["part"] == "break":
            y = _high(_tones(x, 1.5), sr, 180)
        else:
            up = np.linspace(0, 1, len(x), dtype=np.float32)[:, None]
            y = _high(x, sr, 150) * (1 - up) + _high(x, sr, 500) * up
            y[-int(bar / 4 * sr):] *= 0.05
        y[:soft] = y[:soft] * np.linspace(0, 1, soft, dtype=np.float32)[:, None] + x[:soft] * np.linspace(1, 0, soft, dtype=np.float32)[:, None]
        out[a:b] = y
    return out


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


def loudness_gain(x: np.ndarray, sr: int, target: float = 0.25) -> float:
    """brings the loud parts to a club level that still leaves room for the kick"""
    return target / float(np.sqrt(np.percentile(_power(_as_heard(x, sr), sr), 90)))
