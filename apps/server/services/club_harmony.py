"""The new music follows the chords of the song. The music model keeps to the key, but plays chords of its own choice in it, and they clash with
the vocals (the owner, 28.12.2026: "the music does not fit"). Club music is made of loops: every place of the remix gets those bars of the new
music whose chords fit the vocals and the chords of the song best, in pieces of four bars, or two where that is much better."""

import numpy as np

HALVES = 2              # chords change every half bar at most
JUMP = (0.12, 0.45)     # what a cut costs at a line of four bars, and at one of two bars. Fit goes from -1 to 1
AGAIN = 0.08            # playing the same bars once more costs a little: variety
POOR = (0.2, 0.45)      # from here on up the chords of the new music are not in the way of the vocals
SHIFT = (0.08, 0.015)   # what moving the pitch must bring at least, and more for every semitone


def tones(x: np.ndarray, sr: int, bar: float, bars: int) -> np.ndarray:
    """(bars, halves, 12): how much of every note is heard, without drums and the deepest bass"""
    import librosa
    from scipy.signal import butter, sosfiltfilt
    y = librosa.resample(x.mean(1).astype(np.float32), orig_sr=sr, target_sr=22050)
    want = int(np.ceil(bars * bar * 22050)) + 4096
    y = np.pad(y, (0, max(0, want - len(y))))[:want]
    y = sosfiltfilt(butter(4, 100, "high", fs=22050, output="sos"), y).astype(np.float32)
    c = np.abs(librosa.cqt(librosa.effects.harmonic(y, margin=2.0), sr=22050, hop_length=1024, fmin=librosa.note_to_hz("C3"), n_bins=48))
    c = np.array([c[k::12].sum(0) for k in range(12)])
    cut = (np.arange(bars * HALVES + 1) * bar / HALVES * 22050 / 1024).astype(int)
    return np.array([c[:, a:max(a + 1, b)].mean(1) for a, b in zip(cut[:-1], cut[1:])]).reshape(bars, HALVES, 12)


def _unit(c: np.ndarray) -> np.ndarray:
    c = c - c.mean(-1, keepdims=True)
    return c / (np.linalg.norm(c, axis=-1, keepdims=True) + 1e-9)


def fits(wanted: list[tuple[np.ndarray, np.ndarray]], music: np.ndarray, semitones: int = 0) -> np.ndarray:
    """(bars of the remix, bars of the music): how well the notes fit. wanted: (tones, weight of every bar)"""
    m = _unit(np.roll(music, semitones, -1))
    return sum(np.einsum("tpc,spc->ts", _unit(w), m) / HALVES * weight[:, None] for w, weight in wanted)


def order(fit: np.ndarray, plan: list[dict]) -> np.ndarray:
    """which bar of the music plays in every bar of the remix. A part takes only bars of its own (a drop stays a drop)"""
    bars, have = fit.shape
    out = np.minimum(np.arange(bars), have - 1)
    for s in plan:
        first, end = s["at"], min(s["at"] + s["bars"], bars)
        own = np.arange(first, min(end, have))
        if s["part"] in ("build", "break") or len(own) < 4 or end <= first:
            continue
        cost, back = None, []
        for t in range(first, end):
            step = (t - first) % 4
            here = np.where((own - first) % 2 == step % 2, fit[t, own], -99.0)
            if cost is None:
                cost = here + np.where((own - first) % 4 == 0, 0, -0.1)
                continue
            stay = np.concatenate([[-99.0], cost[:-1]])                   # the next bar of the music
            came = np.arange(len(own)) - 1
            if step % 2 == 0:
                for j in range(len(own)):
                    price = np.full(len(own), JUMP[0] if step == 0 and (own[j] - first) % 4 == 0 else JUMP[1])
                    price[(np.arange(len(own)) == j + 3) | (np.arange(len(own)) == j + 1)] += AGAIN
                    go = cost - price
                    k = int(go.argmax())
                    if go[k] > stay[j]:
                        stay[j], came[j] = go[k], k
            cost, back = stay + here, back + [came]
        j = int(cost.argmax())
        for t in range(end - 1, first - 1, -1):
            out[t] = own[j]
            if t > first:
                j = back[t - first - 1][j]
    return out


def choose(wanted: list[tuple[np.ndarray, np.ndarray]], music: np.ndarray, plan: list[dict]) -> tuple[int, np.ndarray, float, float]:
    """(semitones, bars, fit before, fit after)"""
    main = [t for s in plan if s["part"] not in ("build", "break") for t in range(s["at"], s["at"] + s["bars"])]
    total = max(1e-9, float(sum(w[main].sum() for _, w in wanted)))
    now = np.minimum(np.arange(len(wanted[0][0])), len(music) - 1)
    best = None
    for up in sorted(range(-6, 6), key=abs):
        fit = fits(wanted, music, up)
        bars = order(fit, plan)
        score = float(fit[main, bars[main]].sum()) / total
        if up == 0:
            before = float(fit[main, now[main]].sum()) / total
        worth = score - (SHIFT[0] + SHIFT[1] * abs(up) if up else 0)
        if best is None or worth > best[0]:
            best = (worth, up, bars, score)
    return best[1], best[2], before, best[3]


def play(music: np.ndarray, sr: int, bar: float, bars: np.ndarray) -> np.ndarray:
    """the bars one after another, with short cross-fades just before the beat"""
    n = len(bars)
    out = np.zeros((int(round(n * bar * sr)), music.shape[1]), np.float32)
    lead, fade = int(0.012 * sr), int(0.010 * sr)
    k = 0
    while k < n:
        e = k + 1
        while e < n and bars[e] == bars[e - 1] + 1:
            e += 1
        a, b, src = int(round(k * bar * sr)), int(round(e * bar * sr)), int(round(bars[k] * bar * sr))
        head = lead if k and src >= lead else 0
        piece = music[src - head:src + b - a].copy()
        if head:
            ramp = np.linspace(0, 1, fade, dtype=np.float32)[:, None]
            piece[:fade] *= ramp
            out[a - head:a - head + fade] *= 1 - ramp
            out[a - head + fade:a] = 0
        end = min(len(out), a - head + len(piece))
        out[a - head:end] += piece[: end - a + head]
        k = e
    return out


def move(music: np.ndarray, sr: int, semitones: int, level: float = 1.0) -> np.ndarray:
    """The notes higher or lower and quieter, the drums and the deep bass stay as they are"""
    import librosa
    from services.club_arrange import _high
    from services.club_remix import stretch
    if not semitones and level == 1:
        return music
    held = np.stack([librosa.effects.harmonic(np.ascontiguousarray(music[:, c]), margin=1.0) for c in range(music.shape[1])], 1)
    new = stretch(held, sr, 1.0, semitones)[: len(music)] if semitones else held
    if level < 1:
        new = new - (1 - level) * _high(new, sr, 120)
    return (music - held + new).astype(np.float32)


def follow(music: np.ndarray, sr: int, tempo: float, plan: list[dict], voice: tuple | None, chords: tuple | None) -> tuple[np.ndarray, float | None]:
    """`music` (on the grid) with its bars in the order that fits. voice, chords: (samples, sr) of the arranged vocals and the chords of the song.
    Also how well it fits now (1 = the same notes): where it is little, its own chords are quieter, and the caller plays those of the song louder"""
    bar, bars = 240 / tempo, sum(s["bars"] for s in plan)
    have = min(bars, int(len(music) / sr / bar + 0.02))
    wanted = []
    if chords is not None:
        wanted.append((tones(*chords, bar, bars), np.full(bars, 0.6)))
    if voice is not None:
        x, vsr = voice
        loud = np.array([float(np.sqrt(np.mean(x[int(k * bar * vsr):int((k + 1) * bar * vsr)] ** 2) + 1e-12)) if int(k * bar * vsr) < len(x) else 0.0 for k in range(bars)])
        wanted.append((tones(x, vsr, bar, bars), 0.4 * np.minimum(1, loud / (np.percentile(loud, 90) + 1e-9))))
    if not wanted or have < 8:
        return music, None
    up, which, before, after = choose(wanted, tones(music, sr, bar, have), plan)
    print("Remix: chords fit %.2f, now %.2f (%+d semitones, bars %s)" % (before, after, up, " ".join(str(int(k)) for k in which)), flush=True)
    level = float(np.interp(after, POOR, (0.4, 1.0))) if chords is not None else 1.0
    if after < before + 0.02:
        return move(music, sr, 0, level), before
    return play(move(music, sr, up, level), sr, bar, which), after
