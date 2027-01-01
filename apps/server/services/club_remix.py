"""A remix as a club version (owner, 27.12.2026): any song in, a new club track out, with a tempo and a length of its own.

Three ways with the singing:
- keep: the song is laid out as a club track (services/club_arrange.py) at the new tempo, and the model the user has chosen plays all of it
  anew in the style (cover, half close to the song). Its own singing is taken out and the original vocals go on top; drums of the app join
  in only where the model plays none.
- none: the same without the vocals.
- sing: the lyrics are sung again by a new voice. The model works from the whole song (cover), at the new tempo and length.

Until 1.0.204 "keep" let the Base model make bass and synths around the vocals and the app played the drums. The owner's verdict: "only a
simple beat with the vocals over it, no new creation, no arrangement". 1.0.205 to 1.0.213 let the model play freely from the words alone: its
chords clashed with the vocals and it had little punch ("the remix tool simply makes no good tracks"). Both ways are gone.
"""
from __future__ import annotations

import os
import re
import subprocess
import tempfile
import threading

import numpy as np

MODES = ("keep", "sing", "none")
BLOCK = 4                                   # bars: songs are cut and lengthened in whole phrases
EXTRA_BARS = 2                              # the model may begin on any beat of the bar and play a little faster than asked for
CLOSENESS = 0.444                           # how close it stays to the song (acecpp.cover_params): the song decides the first half of its steps, the style the second
FREEST = 0.31                                # the sketch of new chords: it has to take them over, there is nothing else of the song in it (3 of 8 steps)
FREER = 0.167                                # "More freedom": only the first quarter of its steps (owner, 1.1.2027: both sound good, let the user choose)
# what makes a style that style: one word alone gives the model too much room
STYLES = {
    "tech house": "tech house, hard punchy four-on-the-floor kick, groovy rolling deep bassline, crisp off-beat hi-hats, percussive loops, short funky synth stabs, tight dry drums",
    "deep house": "deep house, round deep four-on-the-floor kick, warm sub bassline, mellow electric piano chords, shuffled hi-hats, smooth pads, soulful, late night",
    "afro house": "afro house, deep four-on-the-floor kick, organic african percussion, congas and shakers, deep warm rolling bass, hypnotic marimba melody, tribal, spiritual",
    "progressive house": "progressive house, solid four-on-the-floor kick, driving deep bassline, long evolving synth layers, plucked melody, wide emotional chords, crisp hi-hats, uplifting",
    "house": "classic 1990s chicago house, punchy four-on-the-floor kick, bouncing organ bass, bright piano chords, off-beat open hi-hats, claps on two and four, funky, soulful, joyful",
    "melodic techno": "dark melodic techno, hard four-on-the-floor kick, rolling deep bassline, hypnotic synth sequence, crisp off-beat hi-hats, dark atmospheric pads, cool and mysterious",
    "hard techno": "hard techno, very fast pounding distorted kick, screaming acid synth, rumbling bass, sharp hi-hats, industrial rave, aggressive",
    "techno": "driving techno, hard pounding four-on-the-floor kick, dark rumbling bassline, metallic off-beat hi-hats, hypnotic synth sequence, industrial warehouse atmosphere",
    "trance": "uplifting trance, hard four-on-the-floor kick, rolling off-beat bass, supersaw lead melody, arpeggiated synths, bright open hi-hats, euphoric, emotional, epic",
    "edm": "festival edm, huge big room kick, deep sidechained bass, supersaw chords, bright synth lead melody, energetic, anthemic",
    "drum and bass": "drum and bass, fast punchy breakbeat, chopped amen break, hard snappy snare, deep rolling reese bass, crisp hi-hats, atmospheric pads",
    "dubstep": "dubstep, heavy half-time drums, huge snare on three, growling wobble bass, massive sub bass, dark atmosphere",
    "uk garage": "uk garage, punchy 2-step shuffled drums, skippy crisp hi-hats, warm bouncing sub bassline, chopped organ chords",
    "disco": "1970s disco, funk, punchy live drum kit, four-on-the-floor kick, open hi-hats, slap bass guitar, wah rhythm guitar, string section, brass stabs, groovy, joyful",
    "amapiano": "amapiano, deep log drum bassline, soft kick, shuffling shakers, jazzy piano chords, laid-back south african groove, airy pads",
    "moombahton": "moombahton, hard dembow drums, fat deep bass, bright brass stabs, tropical synth lead",
    "reggaeton": "reggaeton, punchy dembow rhythm, deep 808 bass, latin percussion, plucked synth melody",
    "lofi hip hop": "lofi hip hop, dusty laid-back drums, warm vinyl crackle, jazzy electric piano, soft round bass",
    "hip hop": "hip hop, hard boom bap drums, cracking snare, deep 808 bass, sampled melody loop",
    "synthwave": "synthwave, 80s analog synths, punchy drum machine, gated reverb snare, pulsing bass arpeggio, nostalgic neon atmosphere",
}
CALM = ("lofi hip hop", "hip hop", "synthwave", "disco", "amapiano")       # styles without a big drop


def is_calm(caption: str) -> bool:
    return any(re.search(r"\b" + n + r"\b", caption, re.I) for n in CALM)


def style_text(prompt: str) -> str:
    """The user's words with the first style named in them written out."""
    names = sorted(STYLES, key=len, reverse=True)
    m = re.search(r"\b(" + "|".join(names) + r")\b", prompt, re.I)
    if not m:
        return prompt
    return prompt[:m.start()] + STYLES[m[1].lower()] + prompt[m.end():]


# ── tempo and layout (pure) ───────────────────────────────────────────────────

def matching_tempo(bpm: float, target: float) -> float:
    """The tempo of the song as counted for the remix: half or double time when that is closer, so the vocals are stretched as little
    as possible (a rap at 80 fits house at 124 better than counted as 160 ... whichever is nearer)."""
    return min((bpm * m for m in (0.5, 1.0, 2.0)), key=lambda b: abs(np.log(target / b)))


def bars_for(seconds: float, bpm: float) -> int:
    """Whole phrases of 4 bars, at least two."""
    return max(2 * BLOCK, int(round(seconds * bpm / 240 / BLOCK)) * BLOCK)


def layout(sung: list[float], want: int) -> list[int | None]:
    """Which bar of the song (None = no vocals) each of the `want` bars of the remix takes its vocals from. `sung`: how much is sung in
    each bar of the song. As long as the song: the song as it is. Shorter: the part with the most singing, with a short intro and
    ending. Longer: room at the start, in the middle (the break) and at the end; what is still missing repeats that part."""
    blocks = [list(range(i, min(i + BLOCK, len(sung)))) for i in range(0, len(sung), BLOCK)] or [[]]
    weight = [sum(sung[b] for b in bl) for bl in blocks]
    n = max(1, want // BLOCK)

    def best(size: int) -> int:
        size = min(size, len(blocks))
        return max(range(len(blocks) - size + 1), key=lambda a: (sum(weight[a:a + size]), -a))

    if n <= len(blocks):
        lead = 0 if n == len(blocks) or n < 4 else 1
        tail = 0 if n == len(blocks) or n < 6 else 1
        size = n - lead - tail
        a = best(size)
        order: list[int | None] = [None] * lead + list(range(a, a + size)) + [None] * tail
    else:
        order = list(range(len(blocks)))
        extra = n - len(blocks)
        start = min(extra, 2)
        extra -= start
        rest = min(extra, 2)
        extra -= rest
        middle: list[int | None] = [None] * min(extra, 4)
        extra -= len(middle)
        while extra > 0:                                             # still longer: the strongest part once more, then room again
            size = min(extra, 8, len(blocks))
            a = best(size)
            middle += list(range(a, a + size))
            extra -= size
            if extra > 0:
                middle.append(None)
                extra -= 1
        lo, hi = max(1, len(blocks) // 2), min(len(blocks), max(2, int(np.ceil(len(blocks) * 0.8))))
        cut = min(range(lo, hi), key=lambda i: weight[i]) if hi > lo else len(blocks)    # where the least is sung
        order = [None] * start + order[:cut] + middle + order[cut:] + [None] * rest
    out: list[int | None] = []
    for b in order:
        bars = blocks[b] if b is not None else []
        out += [bars[i] if i < len(bars) else None for i in range(BLOCK)]
    return out


def closeness(freedom: int, made: int) -> float:
    """How long the model hears what `prepare` has laid out (acecpp.cover_params). made: what prepare could really do (see freedom there)"""
    return FREEST if made >= 3 else FREER if freedom >= 1 else CLOSENESS


def club_caption(caption: str, power: int = 60, sung: bool = False, free: bool = False) -> str:
    """The words for the music model: the style, and how a finished club track of it is built and mixed. Without such words (1.0.210 to 1.0.213)
    the music came out with little bass and soft drums; the owner's best own track had them in its prompt, and so had the first sample of the
    remix he called better than everything before (28.12.2026). What the kick, the bass and the drums are like stands in STYLES, for every
    style its own. power: 0 relaxed .. 100 peak time. sung: the original vocals are in what the model hears. free: it hears chords only and invents the rest"""
    said = [t for t in (x.strip() for x in caption.split(",")) if t and t.lower() != "instrumental"]
    calm = is_calm(caption)
    feel = ["laid-back club track"] if power <= 40 else ["high energy", "peak time club track"] if power >= 75 else ["club track"] if calm else ["peak time club track"]
    build = [] if calm else ["long build-up and heavy drop"]
    return ", ".join(said + feel + build + ["modern polished club mix"] +
                     (["catchy memorable synth lead riff" + ("" if calm else " in the drop"), "call and response", "instrumental"] if free else
                      ["short repeated vocal hook" if sung else "instrumental"]))


def phrase_start(levels: np.ndarray) -> int:
    """How many bars (0..7) before bar 0 the eight-bar phrases of the song begin. `levels`: (bars, bands) in dB. Dance music changes
    every eight bars; where the changes lie says where the phrases begin. 0 when that is not clear."""
    n = len(levels)
    if n < 24:
        return 0
    jump = np.zeros(n)
    for k in range(2, n - 1):
        jump[k] = np.minimum(np.abs(levels[k:k + 2].mean(0) - levels[k - 2:k].mean(0)), 12).sum()
    total = np.array([jump[p::8].sum() for p in range(8)])
    top = int(total.argmax())
    return (-top) % 8 if total[top] > 1.5 * np.median(total) + 1e-6 else 0


def bar_levels(music: np.ndarray, sr: int, starts: np.ndarray) -> np.ndarray:
    """dB of the bass and of the rest in every bar. `starts`: seconds of every bar and of the end"""
    from scipy.signal import butter, sosfiltfilt
    mono = music.mean(1)
    low = sosfiltfilt(butter(4, 120, fs=sr, output="sos"), mono)
    at = [max(0, int(s * sr)) for s in starts]
    db = lambda x: 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-3) if len(x) else -60.0  # noqa: E731
    return np.array([[db(low[a:b]), db((mono - low)[a:b])] for a, b in zip(at, at[1:])])


def runs(plan: list[int | None]) -> list[tuple[int, int, int]]:
    """(bar in the remix, bar in the song, number of bars) of the parts that follow each other in the song too"""
    out: list[tuple[int, int, int]] = []
    for i, b in enumerate(plan):
        if b is None:
            continue
        if out and out[-1][0] + out[-1][2] == i and out[-1][1] + out[-1][2] == b:
            out[-1] = (out[-1][0], out[-1][1], out[-1][2] + 1)
        else:
            out.append((i, b, 1))
    return out


def lay_out(x: np.ndarray, sr: int, first: float, bar: float, plan: list[int | None]) -> np.ndarray:
    """`x` (samples, 2), already at the new tempo with bar 0 at `first` seconds, in the order of `plan`. A part that is taken out of its
    place starts a beat early where the remix has room for it (a pickup), and its last word fades out over one beat."""
    total = int(round(len(plan) * bar * sr))
    out = np.zeros((total, x.shape[1]), np.float32)
    parts = runs(plan)
    for n, (to, frm, count) in enumerate(parts):
        room_before = to - (parts[n - 1][0] + parts[n - 1][2] if n else 0)
        room_after = (parts[n + 1][0] if n + 1 < len(parts) else len(plan)) - (to + count)
        early = bar / 4 if room_before else 0.0
        late = bar / 4 if room_after else 0.0
        a = int(round((first + frm * bar - early) * sr))
        b = int(round((first + (frm + count) * bar + late) * sr))
        at = int(round((to * bar - early) * sr))
        if a < 0:
            at, a = at - a, 0
        piece = x[a:min(b, len(x))].astype(np.float32).copy()
        piece = piece[: max(0, total - at)]
        fade = min(int(0.03 * sr), len(piece) // 2)
        if fade:
            ramp = np.linspace(0, 1, fade, dtype=np.float32)[:, None]
            if a > 0:
                piece[:fade] *= ramp
            out_fade = min(max(fade, int(late * sr)), len(piece))
            piece[-out_fade:] *= np.linspace(1, 0, out_fade, dtype=np.float32)[:, None]
        out[at:at + len(piece)] += piece
    return out


# ── sound ─────────────────────────────────────────────────────────────────────

def stretch(x: np.ndarray, sr: int, ratio: float, semitones: int = 0) -> np.ndarray:
    """`x` (samples, 2) `ratio` times as long, `semitones` higher or lower. Only the tempo and not by much: the
    Studio's own stretcher, it joins pieces of the real recording and stays closest to the voice. Else ffmpeg's rubberband with kept
    formants."""
    import soundfile as sf
    if abs(ratio - 1) < 1e-4 and not semitones:
        return x
    want = int(round(len(x) * ratio))
    y = None
    from services.master_export import ffmpeg_exe
    exe = ffmpeg_exe() if semitones or not 0.8 <= ratio <= 1.25 else None
    if exe:
        with tempfile.TemporaryDirectory(prefix="ams_remix_") as d:
            a, b = os.path.join(d, "a.wav"), os.path.join(d, "b.wav")
            sf.write(a, x, sr, subtype="FLOAT")
            try:
                r = subprocess.run([exe, "-v", "error", "-y", "-i", a, "-af", f"rubberband=tempo={1 / ratio:.8f}:pitch={2 ** (semitones / 12):.8f}:formant=preserved:pitchq=quality",
                                    "-ar", str(sr), "-c:a", "pcm_f32le", b], capture_output=True, timeout=900,
                                   creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
                if r.returncode == 0:
                    y = sf.read(b, dtype="float32", always_2d=True)[0]
            except (OSError, subprocess.SubprocessError):
                y = None
    if y is None or abs(len(y) - want) > sr:
        if semitones:
            raise RuntimeError("The pitch of the vocals could not be changed with this ffmpeg. Set the pitch to 0.")
        from services.samples import wsola
        y = wsola(x, ratio)
    if len(y) < want:
        y = np.concatenate([y, np.zeros((want - len(y), y.shape[1]), np.float32)])
    return y[:want]


def beat_times(found: dict, tracked: dict | None, counted: float, seconds: float) -> tuple[np.ndarray, int]:
    """(seconds of every beat from before the start of the song to after its end, index of the first "one" inside it), counted in the
    tempo `counted` (half, once or twice the one that was found)"""
    if tracked:
        t, one = np.asarray(tracked["beats"], float), int(tracked["one"])
        own = 60 / float(np.median(np.diff(t)))
    else:                                                                # one tempo for the whole song
        own = float(found.get("bpm") or counted)
        t = float(found.get("downbeat") or 0.0) + np.arange(max(8, int(seconds * own / 60) + 1)) * 60 / own
        one = 0
    if counted < own * 0.75:
        t, one = t[one % 2::2], one // 2
    elif counted > own * 1.5:
        t, one = np.interp(np.arange(2 * len(t) - 1) / 2, np.arange(len(t)), t), one * 2
    a, b = float(np.median(np.diff(t[:9]))), float(np.median(np.diff(t[-9:])))
    front, back = max(0, int(np.ceil(t[0] / a))), max(0, int(np.ceil((seconds - t[-1]) / b))) + 4
    t = np.concatenate([t[0] - a * np.arange(front, 0, -1), t, t[-1] + b * np.arange(1, back + 1)])
    return t, (one + front) % 4


def to_grid(x: np.ndarray, sr: int, times: np.ndarray, beat: float, semitones: int = 0) -> np.ndarray:
    """`x` with every beat (`times`, seconds) exactly `beat` seconds after the one before; the first one lies at 0. The pitch stays, or
    is `semitones` higher or lower."""
    from services.samples import wsola
    ratio = beat / float(np.mean(np.diff(times)))
    if semitones or not 0.8 <= ratio <= 1.25:                            # the big step first, evenly
        x, times = stretch(x, sr, ratio, semitones), times * ratio
        if np.abs(times - times[0] - beat * np.arange(len(times))).max() < 0.002:
            at = int(round(times[0] * sr))
            return x[at:] if at >= 0 else np.concatenate([np.zeros((-at, x.shape[1]), np.float32), x])
    half = 1024
    want = (np.arange(int(np.ceil((len(times) - 1) * beat * sr / half))) + 1) * half / sr       # the middle of every piece
    at = np.interp(want, beat * np.arange(len(times)), times) * sr - half
    room = int(max(0, -at.min())) + 1024
    x = np.concatenate([np.zeros((room, x.shape[1]), np.float32), x, np.zeros((4096, x.shape[1]), np.float32)])
    return wsola(x, 1.0, at=at + room)


def without_overtones(chroma: np.ndarray) -> np.ndarray:
    """A single low note also sounds a fifth and a major third higher: a song that rests on one D looked like D major even in minor."""
    c = np.asarray(chroma, float) / (float(np.max(chroma)) or 1.0)
    return np.maximum(0, c - 0.35 * np.roll(c, 4) - 0.2 * np.roll(c, 7))


def key_name(music: np.ndarray, sr: int, voice: np.ndarray | None = None) -> str | None:
    """The key as the music model reads it (music and vocals count the same), None when it is not clear. Without bass and drums: the kick
    has a tone of its own and used to be counted as the root."""
    import librosa
    from scipy.signal import butter, sosfiltfilt
    from services.transcribe import _MAJ, _MIN, KEY_NAMES, key_of
    total = np.zeros(12)
    for x in (music, voice):
        if x is None or not len(x):
            continue
        y = librosa.resample(x.mean(1).astype(np.float32), orig_sr=sr, target_sr=22050)[: 22050 * 150]
        y = sosfiltfilt(butter(6, 220, "high", fs=22050, output="sos"), y).astype(np.float32)
        y = librosa.effects.harmonic(y, margin=4.0)
        c = librosa.feature.chroma_cqt(y=y, sr=22050, fmin=librosa.note_to_hz("C4"), n_octaves=4).mean(1)
        total += without_overtones(c)
    if total.max() <= 0:
        return None
    root, mode, sure = key_of(total)
    others = [float(np.corrcoef(np.roll(p, r), total)[0, 1]) for r in range(12) for p, m in ((_MAJ, "major"), (_MIN, "minor")) if (r, m) != (root, mode)]
    clear = sure >= 0.55 or (sure >= 0.45 and sure - max(others) >= 0.1)     # a little less sure is enough when no other key comes close
    return f"{KEY_NAMES[root]} {mode}" if clear else None


SPLIT_MODEL = "Kim_Vocal_2.onnx"             # made for clean vocals


_separating = threading.Lock()               # the analysis and the remix may ask for the same song: the second one waits and takes the result


def _split_fast(path: str, report) -> tuple[np.ndarray, np.ndarray, int]:
    import shutil
    import soundfile as sf
    from api.routes.stems import StemSplitRequest, run_mdx
    files = run_mdx(StemSplitRequest(filePath=path, model="mdx_vocals"), lambda pct, text=None: report(f"separating the vocals from the music: {int(pct)} %"),
                    model=SPLIT_MODEL)
    folder = os.path.dirname(files["vocals"])
    try:
        v, sr = sf.read(files["vocals"], dtype="float32", always_2d=True)
        m, msr = sf.read(files["instrumental"], dtype="float32", always_2d=True)
    finally:
        if os.path.basename(folder).startswith("stems_"):
            shutil.rmtree(folder, ignore_errors=True)
    if sr != msr:
        raise RuntimeError("the two files do not have the same sample rate")
    n = min(len(v), len(m))
    return v[:n], m[:n], sr


def separate(path: str, report=lambda text: None) -> tuple[np.ndarray, np.ndarray, int]:
    """(vocals, music, sample rate), once per song. With "Fast vocal separation" installed: that one, it also computes on AMD and Intel
    graphics cards; else Demucs, which without an NVIDIA card computes on the processor."""
    from services import revoice
    with _separating:
        py = os.environ.get("AMS_SEP_PYTHON")
        if py and os.path.exists(py):
            try:
                return revoice.separate_cached(path, lambda p: _split_fast(p, report), "mdx")
            except Exception as e:  # noqa: BLE001 - not usable here: the other way
                print(f"[remix] fast vocal separation: {getattr(e, 'detail', e)}; Demucs separates the vocals", flush=True)
        return revoice.separate_cached(path)


def tuned(x: np.ndarray, cents: float) -> np.ndarray:
    """`x` that many cents higher, and that much shorter (the beats are laid on the grid afterwards)"""
    from scipy.signal import resample_poly
    return resample_poly(x, 4000, int(round(4000 * 2 ** (cents / 1200))), axis=0).astype(np.float32)


def prepare(path: str, mode: str, bpm: float | None, seconds: float | None, out_wav: str, report=lambda text: None, stems=None, grid=None, semitones: int = 0, tracker=None,
            style: str = "", power: int = 60, freedom: int = 0) -> dict:
    """Says how the remix is laid out: bpm, seconds, key, warnings. keep and none: a new club track (services/club_arrange.py), which the music
    model plays freely from the words, the tempo and the key; freedom: what it hears of the song. 0 and 1 all of it, 2 only its chords,
    3 new chords that fit what is sung (2 when the key is not clear). The song's voice and chords are written next to `out_wav` for `finish`. sing: the
    song itself, at the new tempo and length, is written to `out_wav`: the model plays from it."""
    import soundfile as sf
    from services import beats, club_arrange as ca, club_drums, revoice
    from services.samples import analyze
    if mode not in MODES:
        raise ValueError("Unknown remix mode: %s" % mode)
    warnings: list[str] = []
    report("separating the vocals from the music (once per song)")
    vocals, music, sr = (stems or separate)(path, report)
    has_vocals = revoice._has_vocals(vocals, music)
    if mode == "keep" and not has_vocals:
        raise RuntimeError("The song has no vocals to keep. Choose “No vocals” for this song.")
    report("finding the tempo of the song")
    tracked = None if grid else (tracker or beats.track)((vocals + music).mean(1), sr)
    found = grid or tracked or analyze(path)
    own = float(found.get("bpm") or 0)
    if not own:
        own = float(bpm or 120)
        warnings.append("No clear beat was found in the song: its vocals may not sit exactly on the new beat.")
    elif not tracked and found.get("steady") is False:
        warnings.append("The tempo of the song is not steady (live playing?): its vocals may drift a little against the new beat.")
    target = float(bpm or round(own))
    counted = matching_tempo(own, target)
    ratio = counted / target
    if not 0.7 <= ratio <= 1.4:
        warnings.append("The new tempo (%d BPM) is far from the song (%d BPM): the vocals can sound stretched." % (round(target), round(own)))
    bar, length = 240 / target, len(music) / sr
    times, one = beat_times(found, tracked, counted, length)
    starts = times[one::4]                                               # of every bar, in the song
    count = max(1, int(np.sum(starts < length - 0.25 * 240 / counted)))
    starts = np.concatenate([starts, starts[-1] + 240 / counted * np.arange(1, 3)])[: count + 1]
    first = one * 60 / target                                            # bar 0 once every beat lies on the grid
    if mode != "sing" and found.get("bpm"):
        before = phrase_start(bar_levels(music, sr, starts))              # bar 0 is the start of a phrase then, maybe before the file starts
        starts = np.concatenate([starts[0] - 240 / counted * np.arange(before, 0, -1), starts])
        first, count = first - before * bar, count + before
    want = bars_for(seconds, target) if seconds else int(np.ceil(count / BLOCK)) * BLOCK
    want = min(want, int(600 / bar) // BLOCK * BLOCK)                    # the engine makes ten minutes at most
    made = {"mode": mode, "bpm": int(round(target)), "tempo": target, "song_bpm": own, "bars": want, "warnings": warnings}
    if mode == "sing":
        level = lambda k: float(np.sqrt(np.mean(vocals[max(0, int(starts[k] * sr)): max(1, int(starts[k + 1] * sr) + 1)] ** 2) + 1e-12))  # noqa: E731
        sung = np.array([level(k) for k in range(count)])
        top = float(np.percentile(sung, 90))
        plan = layout(np.where(sung > 0.12 * top, sung / max(top, 1e-9), 0.0).tolist(), want)
        report("bringing the song to the new tempo")
        y = lay_out(to_grid(vocals + music, sr, times, 60 / target), sr, first, bar, plan)
        peak = float(np.abs(y).max()) if len(y) else 0.0
        sf.write(out_wav, y * (0.98 / peak) if peak > 0.98 else y, sr, subtype="PCM_16")
        return {**made, "heard": out_wav, "files": [out_wav], "seconds": len(y) / sr, "key": None}
    report("bringing the song to the new tempo")
    cents = ca.tuning(music, sr)
    up = -cents if cents is not None and abs(cents) > 4 else 0.0         # the new music is at 440 Hz

    def on_grid(x: np.ndarray) -> np.ndarray:                            # bar 0 at 0 s, in tune, every beat in its place
        t = times
        if up:
            x, t = tuned(x, up), times / 2 ** (up / 1200)
        x = to_grid(x, sr, t, 60 / target, semitones if mode == "keep" else 0)
        a = int(round(first * sr))
        return x[a:] if a >= 0 else np.concatenate([np.zeros((-a, x.shape[1]), np.float32), x])
    music = on_grid(music)
    voice = on_grid(vocals) if has_vocals else music
    report("finding verse and chorus, and planning the remix")
    sung = ca.bar_loudness(voice, sr, bar)
    parts = ca.song_parts(sung, ca.likeness(voice, sr, bar, max(1, len(sung) // ca.BLOCK)))
    plan = ca.sections(want, parts)
    kit = club_drums.kit_for(style)
    key = key_name(music, sr, voice if has_vocals else None)
    # what the model plays from: the song itself in the arrangement, the tempo and the key of the remix. It plays all of it anew in the style,
    # so its harmony fits the vocals from the start
    song = np.concatenate([ca.piece(music, sr, bar, b, BLOCK) for s in plan for b in s["song"]])
    dry = None
    if mode == "keep":
        dry = ca.vocals(even(voice, sr), sr, bar, plan)[0]
        dry = np.pad(dry, ((0, max(0, len(song) - len(dry))), (0, 0)))[: len(song)]
    if freedom >= 2:
        level, loop = float(np.sqrt(np.mean(song ** 2))), None
        if freedom >= 3:
            report("choosing new chords for the vocals")
            loop = ca.new_chords(key, ca.sung_notes(dry if dry is not None else song, sr, bar, want))
        sketch = ca.chord_sketch(loop, sr, bar, plan) if loop else ca.chords(music, sr, bar, plan)
        if loop or ca.notes(sketch, sr)[0] >= NO_CHORDS:                 # a song without chords: it hears the song after all
            song = sketch * (0.65 * level / max(1e-6, float(np.sqrt(np.mean(sketch ** 2)))))
            made["freedom"] = 3 if loop else 2
    if dry is not None and "freedom" not in made:
        song = song + dry * ca.voice_gain(dry, song, sr)
    song = np.concatenate([song, np.zeros((int(EXTRA_BARS * bar * sr), 2), np.float32)])
    sf.write(out_wav, song / max(1.0, float(np.abs(song).max()) / 0.95), sr, subtype="PCM_16")
    base = os.path.splitext(out_wav)[0]
    files = [base + "_song.flac", out_wav]
    peak = float(np.abs(music).max()) or 1.0
    sf.write(files[0], music * min(1.0, 0.98 / peak), sr, subtype="PCM_16")   # its chords, if the new music comes without any
    if mode == "keep":
        files.append(base + "_voice.flac")
        peak = float(np.abs(voice).max()) or 1.0
        sf.write(files[-1], voice * min(1.0, 0.98 / peak), sr, subtype="PCM_24")
    return {**made, "heard": out_wav, "voice": files[-1] if mode == "keep" else None,
            "song": files[0], "kit": kit, "pump": len(club_drums.KITS[kit]["kick"]) == 4, "files": files, "seconds": want * bar, "key": key,
            "plan": plan, "parts": parts, "tuned": round(up, 1), "power": power, "contrast": not is_calm(style), "lyrics": ca.words(plan)}


def even(voice: np.ndarray, sr: int) -> np.ndarray:
    """Loud and soft words closer together, so the vocals stay on top of a dense club track (3:1 above the usual level)."""
    from services.revoice import _curve, _rms
    now = _curve(voice.mean(1), sr, 0.03)
    over = np.maximum(now / (0.6 * _rms(voice)), 1.0)
    return (voice * (over ** (-2 / 3))[:, None]).astype(np.float32)


def ready(x: np.ndarray, sr: int) -> np.ndarray:
    """The finished song: peaks held, and also between the samples below 0 dB, so that an MP3 of it does not clip."""
    from scipy.signal import resample_poly
    from services.revoice import limit
    y, step = limit(x, sr, 0.89), 20 * sr
    peak = max((float(np.abs(resample_poly(y[a:a + step], 4, 1, axis=0)).max()) for a in range(0, len(y), step)), default=0.0)
    return y * min(1.0, 0.93 / peak) if peak > 0 else y


def _presence(x: np.ndarray, sr: int) -> float:
    """how loud it is where chords and melodies are heard"""
    from scipy.signal import butter, sosfilt
    return float(np.sqrt(np.mean(sosfilt(butter(2, [300, 5000], "band", fs=sr, output="sos"), x.mean(1)) ** 2)))


def _kicks(plan: dict, where: tuple) -> list[float]:
    return [(s["at"] * 4 + k) * 60 / plan["tempo"] for s in plan["plan"] if s["part"] in where for k in range(s["bars"] * 4)]


NO_CHORDS = 0.12        # finished songs measure 0.23 to 0.43, the owner's remix that "sounds strange" 0.03


def without_kick(music: np.ndarray, sr: int) -> np.ndarray:
    """What strikes below 400 Hz taken out: a faint or uneven kick of the new music, next to that of the app, sounded like two kicks"""
    import librosa
    low = np.clip((500 - librosa.fft_frequencies(sr=sr, n_fft=2048)) / 200, 0, 1)[:, None]
    out = np.empty_like(music)
    for c in range(music.shape[1]):
        d = librosa.stft(np.ascontiguousarray(music[:, c]), n_fft=2048)
        out[:, c] = librosa.istft(d * (1 - low) + librosa.decompose.hpss(d)[0] * low, length=len(music))
    return out


def drums_for(music: np.ndarray, sr: int, plan: dict) -> np.ndarray | None:
    """The drums of the style where the new music has no beat of its own (the model sometimes plays only pads and a bass). None: it has one."""
    from services import club_arrange as ca, club_drums
    bar, four = 240 / plan["tempo"], len(club_drums.KITS[plan["kit"]]["kick"]) == 4
    drops = [ca.groove(music, sr, bar, s["at"], s["bars"], four) for s in plan["plan"] if s["part"] == "drop"]
    # one groove for the whole track: missing in a drop, it is played everywhere. With a beat in the drops nothing is laid over the other parts:
    # a soft kick in the intro was not recognized there, and the owner heard two kicks (28.12.2026)
    needs = [any(not d[g] for d in drops) for g in (0, 1)]
    out = np.zeros_like(music)
    band = lambda x, lo, hi: float(np.sqrt(np.mean(club_drums._band(x.mean(1), sr, lo, hi) ** 2)))  # noqa: E731
    drop = np.concatenate([music[int(s["at"] * bar * sr):int((s["at"] + s["bars"]) * bar * sr)] for s in plan["plan"] if s["part"] == "drop"] or [music])
    middle, deep = band(drop, 150, 1000), band(drop, 35, 110)
    # as loud as in a house track of the model the owner liked: the kick 2 dB over the middle of the music (and never below its bass), claps and
    # hi-hats 9 dB below it
    for g, groups, (lo, hi), level in ((0, ("Kick",), (35, 110), 2), (1, ("Claps", "Hi-Hats", "Percussion"), (1500, 12000), -9)):
        if not needs[g]:
            continue
        where = [s for s in plan["plan"] if s["part"] != "break" and (g or s["part"] != "build")]
        played = {n: club_drums.render(plan["kit"], plan["tempo"], [True] * plan["bars"], sr, n, through=True)[0] for n in groups}
        gain = max(middle * 10 ** (level / 20), deep if g == 0 else 0) / (band(sum(played.values()), lo, hi) or 1)
        for s in where:
            a, b = (int(round(k * bar * sr)) for k in (s["at"], s["at"] + s["bars"]))
            x = sum(v[a:b] for n, v in played.items() if not (n == "Claps" and s["part"] in ("intro", "outro")))
            if s["part"] == "build":                                     # rises, and one beat of silence before the drop
                x = x * np.linspace(0.2, 1, len(x), dtype=np.float32)[:, None]
                x[-int(bar / 4 * sr):] = 0
            x = x[: max(0, len(out) - a)]
            out[a:a + len(x)] += x * gain
    return out if np.any(out) else None


def with_chords(music: np.ndarray, sr: int, plan: dict) -> np.ndarray:
    """The new music came out as drums and noise only: the chords of the song join it, pumping with the kick, so the vocals have a harmony."""
    import soundfile as sf
    from services import club_arrange as ca, club_drums
    from services.library import resample
    song, ssr = sf.read(plan["song"], dtype="float32", always_2d=True)
    x = ca.chords(song, ssr, 240 / plan["tempo"], plan["plan"])
    if ca.notes(x, ssr)[0] < NO_CHORDS:                                  # the song has no chords either (a drum track): nothing to add
        return music
    x = resample(x, ssr, sr) if ssr != sr else x
    x = np.pad(x, ((0, max(0, len(music) - len(x))), (0, 0)))[: len(music)]
    if plan.get("pump"):
        x = club_drums.duck(x, sr, _kicks(plan, ("verse", "drop")))
    now = _presence(x, sr)
    return music + x * min(8.0, CHORD_LEVEL * _presence(music, sr) / now) if now > 1e-6 else music


CHORD_LEVEL = 0.5       # against the new music, 300 to 5000 Hz


def without_singing(path: str) -> tuple[np.ndarray, int] | None:
    """The new music without what the model sings itself (it hears the vocals and tries to sing along). None: it could not be separated"""
    try:
        py = os.environ.get("AMS_SEP_PYTHON")
        if py and os.path.exists(py):
            try:
                return _split_fast(path, lambda text: None)[1:]
            except Exception as e:  # noqa: BLE001 - not usable here: the other way
                print(f"[remix] fast vocal separation: {getattr(e, 'detail', e)}; Demucs separates the vocals", flush=True)
        from services import revoice
        return revoice.separate(path)[1:]
    except Exception as e:  # noqa: BLE001 - it sings softly: better a remix with it than none
        print(f"[remix] the singing of the model stays in: {getattr(e, 'detail', e)}", flush=True)
        return None


def six_tracks(music: np.ndarray, sr: int, near: str, report=lambda text: None) -> tuple[dict[str, np.ndarray], int] | None:
    """The new music in drums, bass, guitar, piano, vocals and other, as on the Stems page (Demucs, 6 stems). None: Demucs is not installed"""
    import shutil
    import soundfile as sf
    from api.routes.stems import StemSplitRequest, run_split
    path = os.path.splitext(near)[0] + "_six.wav"
    folder = None
    try:
        sf.write(path, music, sr, subtype="FLOAT")
        files = run_split(StemSplitRequest(filePath=path, model="htdemucs_6s"),
                          lambda pct, text=None: report(f"last step, splitting the new music into its tracks: {int(pct)} %"))
        folder = os.path.dirname(next(iter(files.values())))
        read = {k: sf.read(f, dtype="float32", always_2d=True) for k, f in files.items()}
        return {k: x for k, (x, _) in read.items()}, next(iter(read.values()))[1]
    except Exception as e:  # noqa: BLE001 - without the tracks: the remix as it was before
        if type(e).__name__ == "Cancelled":
            raise
        print(f"[remix] no six tracks: {getattr(e, 'detail', e)}", flush=True)
        return None
    finally:
        if os.path.exists(path):
            os.remove(path)
        if folder and os.path.basename(folder).startswith("stems_"):
            shutil.rmtree(folder, ignore_errors=True)


TRACKS = {"drums": "Drums", "bass": "Bass", "guitar": "Guitar", "piano": "Piano", "other": "Synths"}


def in_tracks(music: np.ndarray, sr: int, near: str, split=None, report=lambda text: None) -> list[tuple[str, np.ndarray]] | None:
    """The finished music of the remix in its tracks, for the Studio: together they are this music again. The remix itself is not made from them: an
    arrangement made by taking tracks away and looping the kick sounded terrible to the owner (1.1.2027)."""
    from services import club_arrange as ca
    from services.library import resample
    got = (split or six_tracks)(music, sr, near, report)
    if not got:
        return None
    fit = lambda x: np.pad(x, ((0, max(0, len(music) - len(x))), (0, 0)))[: len(music)]  # noqa: E731
    stems = ca.whole({k: fit(resample(x, got[1], sr) if got[1] != sr else x) for k, x in got[0].items()}, music)
    stems["other"] = stems["other"] + stems.pop("vocals", 0)             # its singing was taken out before: what sounds like a voice is a synth
    size = {k: float(np.mean(x ** 2)) for k, x in stems.items()}
    for k in ("guitar", "piano", "bass", "drums"):                       # 40 dB below the music: an empty track, its rest joins the synths
        if size[k] < 1e-4 * sum(size.values()):
            stems["other"] = stems["other"] + stems.pop(k)
    return [(name, stems[k]) for k, name in TRACKS.items() if k in stems]


BELOW = 5.0             # dB the vocals lie under a band that is played for them (the owner liked it in the sample of 1.1.2027)


def steady_grid(music: np.ndarray, sr: int, where: np.ndarray, beat: float) -> np.ndarray:
    """The music with its beats (`where`, seconds) on the grid. One that keeps its tempo is only moved, and stretched evenly when it is a little
    too fast or slow: it stays as it was played. Any other is brought there beat by beat."""
    k = np.arange(len(where))
    pace, first = np.polyfit(k, where, 1)
    if np.percentile(np.abs(where - first - pace * k), 95) > 0.03:
        return to_grid(music, sr, where, beat)
    if abs(pace / beat - 1) * beat * len(k) > 0.02:                      # 20 ms apart at the end
        music, first = stretch(music, sr, beat / pace), first * beat / pace
    at = int(round(first * sr))
    return music[at:] if at >= 0 else np.concatenate([np.zeros((-at, music.shape[1]), np.float32), music])


def under_the_band(dry: np.ndarray, fx: np.ndarray, music: np.ndarray, sr: int, below: float = BELOW) -> tuple[np.ndarray, np.ndarray]:
    """The vocals (and their echoes) `below` dB under the music where words are heard (300 Hz to 5 kHz), following how loud it is, with loud and soft
    words closer together and a little room around them: they belong to the track instead of lying on top of it. The music stays as it is."""
    from scipy.ndimage import gaussian_filter1d, uniform_filter1d
    from scipy.signal import butter, fftconvolve, sosfilt
    mid = butter(2, [300, 5000], "band", fs=sr, output="sos")
    level = lambda x, win: np.sqrt(uniform_filter1d((sosfilt(mid, x.mean(1)) ** 2).astype(np.float64), int(win * sr)) + 1e-12)  # noqa: E731
    high = butter(2, 110, "high", fs=sr, output="sos")
    dry, fx = sosfilt(high, dry, axis=0), 0.6 * sosfilt(high, fx, axis=0)
    now = level(dry + fx, 0.25)
    sung = now > max(1e-5, 0.03 * now.max())
    if now.max() < 1e-5:
        return dry.astype(np.float32), fx.astype(np.float32)
    curve = np.minimum(1, np.sqrt(np.percentile(now[sung], 60) / np.maximum(now, 1e-6)))
    now = level((dry + fx) * curve[:, None], 0.25)
    step = sr // 100
    follow = gaussian_filter1d((level(music, 4.0) / np.sqrt((now[sung] ** 2).mean()) * 10 ** (-below / 20))[::step], 60)
    follow = np.interp(np.arange(len(dry)), np.arange(len(follow)) * step, follow)
    curve = (curve * np.maximum(follow, 0.6 * np.percentile(follow, 90)))[:, None]
    dry, fx = dry * curve, fx * curve
    t = np.arange(int(1.1 * sr)) / sr
    room = np.random.default_rng(1).normal(size=(len(t), 2)) * np.exp(-6.5 * t)[:, None]
    room = sosfilt(butter(2, [250, 6000], "band", fs=sr, output="sos"), room, axis=0)
    room /= np.sqrt((room ** 2).sum(0))
    fx = fx + 0.22 * np.stack([fftconvolve((dry + fx)[:, c], room[:, c])[: len(dry)] for c in (0, 1)], 1)
    return dry.astype(np.float32), fx.astype(np.float32)


def finish(music_wav: str, plan: dict, tracker=None, without=None, split=None, report=lambda text: None) -> dict[str, str]:
    """The new music exactly on the grid, and with keep the original vocals on it in place of the model's own singing. The music itself stays as
    the model made it. Writes over `music_wav`. Returns the tracks it is made of (name → file, all from bar 1 and as loud as in the remix), for
    the Studio. plan["band"]: a model that plays from the score of the remix, without singing and with drums of its own (YuE2): its music stays
    exactly as it is, and the vocals are mixed under it."""
    if plan["mode"] == "sing":
        return {}
    import soundfile as sf
    from services import beats, club_arrange as ca, club_drums
    from services.library import resample
    from services.revoice import limit
    beat, bar = 60 / plan["tempo"], 240 / plan["tempo"]

    def write(pieces: list, gain: float) -> dict[str, str]:
        files = {name: f"{os.path.splitext(music_wav)[0]}_{name.lower().replace(' ', '_')}.flac" for name, _ in pieces}
        for name, x in pieces:
            sf.write(files[name], limit(x * gain, sr, 0.98), sr, subtype="PCM_16")
        return files
    music, sr = sf.read(music_wav, dtype="float32", always_2d=True)
    if music.shape[1] == 1:
        music = np.repeat(music, 2, 1)
    heard = (tracker or beats.track)(music.mean(1), sr)
    band = bool(plan.get("band"))
    if plan["mode"] == "keep" and not band:
        report("taking out what the model sings itself")
        music, sr = (without or without_singing)(music_wav) or (music, sr)
    total = int(round(plan["bars"] * bar * sr))
    where = ca.beat_positions(heard["beats"], beat, plan["seconds"]) if heard else None
    if where is None and heard:                                          # it began on another beat of the bar: the "one" that is heard counts
        where = ca.own_beats(heard["beats"], heard.get("one") or 0, beat, plan["seconds"])
    if where is not None:
        music = (steady_grid if band else to_grid)(music, sr, where, beat)
    music = np.pad(music, ((0, max(0, total - len(music))), (0, 0)))[:total]
    if band:
        pieces: list = []
        if plan["mode"] == "keep":
            voice, vsr = sf.read(plan["voice"], dtype="float32", always_2d=True)
            pieces = ca.vocals(even(resample(voice, vsr, sr) if vsr != sr else voice, sr), sr, bar, plan["plan"])
            pieces = list(zip(("Vocals", "Vocal effects"), under_the_band(*pieces, music, sr, BELOW - plan.get("voice_db", 0))))
        out = sum((x for _, x in pieces), music)
        gain = ca.loudness_gain(out, sr)
        tracks = write(pieces + (in_tracks(music, sr, music_wav, split, report) or [("Music", music)]), gain)
        loud = np.abs(out * gain)
        out = np.where(loud > 0.8, np.sign(out) * (0.8 + 0.18 * np.tanh((loud - 0.8) / 0.18)), out * gain)
        sf.write(music_wav, ready(out.astype(np.float32), sr), sr, subtype="PCM_16")
        return tracks
    if plan.get("song") and ca.notes(music, sr)[0] < NO_CHORDS:
        music = with_chords(music, sr, plan)
    drums = drums_for(music, sr, plan) if plan.get("kit") else None
    if drums is not None:
        if np.sqrt(np.mean(club_drums._band(drums.mean(1), sr, 35, 110) ** 2)) > 0.01:        # its kick plays, not only claps and hi-hats
            music = without_kick(music, sr)
        if plan.get("pump"):
            hits = _kicks(plan, ("intro", "verse", "drop", "outro"))
            top = ca._high(music, sr, 120)                                # the bass makes more room for the kick than the rest does
            music = club_drums.duck(top, sr, hits, 0.5) + club_drums.duck(music - top, sr, hits, 0.92, 0.3)
        music = music + drums
    if plan["mode"] == "none":
        music = ca.contrast([music], sr, bar, plan["plan"])[0] if plan.get("contrast") else music
        gain = min(1.0, ca.loudness_gain(music, sr))
        sf.write(music_wav, ready(music * gain, sr), sr, subtype="PCM_16")
        return write(in_tracks(music, sr, music_wav, split, report) or [], gain) if plan.get("kit") else {}
    voice, vsr = sf.read(plan["voice"], dtype="float32", always_2d=True)
    dry, fx = ca.vocals(even(resample(voice, vsr, sr) if vsr != sr else voice, sr), sr, bar, plan["plan"])
    level = ca.voice_gain(dry, music, sr) * 10 ** (plan.get("voice_db", 0) / 20)
    dry, fx = dry * level, fx * level
    music = ca.make_room(music, dry, sr)
    if plan.get("contrast"):
        new = ca.contrast([dry, fx, music] + ([drums] if drums is not None else []), sr, bar, plan["plan"])
        dry, fx, music, drums = new[0], new[1], new[2], new[3] if drums is not None else None
    gain = ca.loudness_gain(music + dry + fx, sr)
    rest = music - drums if drums is not None else music                 # the kit of the app stays apart: it is clean already
    new = in_tracks(rest, sr, music_wav, split, report) or [("Music", rest)]
    if drums is not None:
        new = [("Drums", drums + dict(new).get("Drums", 0))] + [(n, x) for n, x in new if n != "Drums"]
    tracks = write([("Vocals", dry), ("Vocal effects", fx)] + new, gain)
    out, push = (music + dry + fx) * gain, 0.5 + 0.005 * plan.get("power", 60)
    sf.write(music_wav, ready(np.tanh(out * push) / np.tanh(push), sr), sr, subtype="PCM_16")
    return tracks
