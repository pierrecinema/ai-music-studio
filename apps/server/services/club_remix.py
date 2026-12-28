"""A remix as a club version (owner, 27.12.2026): any song in, new music around it, with a tempo and a length of its own.

Three ways with the singing:
- keep: the original vocals stay. They are taken out of the song, brought to the new tempo (same pitch) and laid out in the new
  length; ACE-Step 1.5 *Base* hears them and makes the music around them (task "complete", which the Turbo models cannot do).
  The original vocals are then laid on top of that music.
- sing: the lyrics are sung again by a new voice. The model works from the whole song (cover), at the new tempo and length.
- none: no singing at all. The model works from the music without the vocals.
"""
from __future__ import annotations

import os
import re
import subprocess
import tempfile
import time
import urllib.request

import numpy as np

MODES = ("keep", "sing", "none")
BLOCK = 4                                   # bars: songs are cut and lengthened in whole phrases
BASE_FILE = "acestep-v15-base-Q4_K_M.gguf"
BASE_URL = "https://huggingface.co/Serveurperso/ACE-Step-1.5-GGUF/resolve/main/" + BASE_FILE
STEPS = 30
GUIDANCE = 5.0
TRACKS = "BASS | SYNTH"                      # the drums come from the app (services/club_drums.py)
# what makes a style that style: one word alone gives the model too much room
STYLES = {
    "tech house": "tech house, four-on-the-floor punchy kick, groovy rolling bassline, crisp off-beat open hi-hats, claps, percussive loops, short synth stabs",
    "deep house": "deep house, soft four-on-the-floor kick, warm deep sub bass, mellow electric piano chords, shuffled hi-hats, smooth pads",
    "afro house": "afro house, four-on-the-floor kick, organic african percussion, congas and shakers, deep warm bass, hypnotic marimba melody",
    "house": "house, four-on-the-floor kick, off-beat open hi-hats, claps on two and four, funky bassline, bright piano chords",
    "techno": "techno, hard driving four-on-the-floor kick, dark rumbling bass, metallic hi-hats, hypnotic synth sequence, industrial warehouse atmosphere",
    "trance": "uplifting trance, four-on-the-floor kick, rolling off-beat bass, supersaw lead, arpeggios, big breakdown and build-up",
    "edm": "festival edm, big room kick, sidechained supersaw chords, energetic build-ups and drops, bright synth lead",
    "drum and bass": "drum and bass, fast breakbeat drums, snappy snare, deep reese bass, atmospheric pads",
    "reggaeton": "reggaeton, dembow rhythm, deep 808 bass, latin percussion, plucked synth melody",
    "hip hop": "hip hop, boom bap drums, hard snare, deep 808 bass, sampled melody loop",
    "synthwave": "synthwave, 80s analog synths, gated reverb snare, pulsing bass arpeggio, nostalgic neon atmosphere",
    "lofi hip hop": "lofi hip hop, dusty laid-back drums, warm vinyl crackle, jazzy electric piano, soft bass",
}
DANCE = ("tech house", "deep house", "afro house", "house", "techno", "trance", "edm", "drum and bass", "reggaeton")


def style_text(prompt: str) -> str:
    """The user's words with the first style named in them written out; dance styles are asked for as a mix for the dance floor."""
    names = sorted(STYLES, key=len, reverse=True)
    m = re.search(r"\b(" + "|".join(names) + r")\b", prompt, re.I)
    if not m:
        return prompt
    name = m[1].lower()
    text = prompt[:m.start()] + STYLES[name] + prompt[m.end():]
    return text + (", energetic club remix for the dance floor, modern polished club mix" if name in DANCE else ", modern polished remix")


# ── the model that hears the vocals ───────────────────────────────────────────

def ensure_base(folder: str, stage=lambda text: None, cancelled=lambda: False, opener=urllib.request.urlopen) -> str:
    """The Base model file; downloaded once (1.4 GB). A download that was cut off goes on where it stopped."""
    path = os.path.join(folder, BASE_FILE)
    if os.path.isfile(path):
        return path
    part = path + ".part"
    have = os.path.getsize(part) if os.path.isfile(part) else 0
    req = urllib.request.Request(BASE_URL, headers={"Range": f"bytes={have}-"} if have else {})
    try:
        with opener(req, timeout=60) as r:
            if have and getattr(r, "status", 206) != 206:          # the server starts from the beginning
                have = 0
            total = have + int(r.headers.get("Content-Length") or 0)
            shown = 0.0
            with open(part, "ab" if have else "wb") as f:
                while True:
                    if cancelled():
                        raise RuntimeError("Stopped.")
                    data = r.read(1 << 20)
                    if not data:
                        break
                    f.write(data)
                    have += len(data)
                    if time.time() - shown > 1:
                        shown = time.time()
                        stage("downloading the model that hears the vocals (only the first time): %d of %d MB" % (have >> 20, total >> 20))
    except OSError as e:
        raise RuntimeError("The model for remixes with the original vocals could not be downloaded (%s). Check the internet connection "
                           "and the free disk space (1.5 GB) and try again: the download goes on where it stopped." % e) from None
    if total and have != total:
        raise RuntimeError("The download of the model for remixes was cut off. Try again: it goes on where it stopped.")
    os.replace(part, path)
    return path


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


def without_drums(caption: str) -> str:
    """The description for bass and synths only: the app plays the drums, words about them make the model add its own."""
    drums = re.compile(r"kick|hi-?hat|clap|snare|percussi|conga|shaker|dembow|\bdrums\b|breakbeat", re.I)
    return ", ".join(t for t in (x.strip() for x in caption.split(",")) if t and not drums.search(t))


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


def key_name(vocals: np.ndarray, sr: int) -> str | None:
    """The key of the vocals as the music model reads it, None when it is not clear (rap)."""
    import librosa
    from services.transcribe import KEY_NAMES, key_of
    y = librosa.resample(vocals.mean(1), orig_sr=sr, target_sr=22050)[: 22050 * 180]
    c = librosa.feature.chroma_cqt(y=y, sr=22050)
    level = librosa.feature.rms(y=y, hop_length=512)[0][: c.shape[1]]
    root, mode, sure = key_of((c[:, : len(level)] * level).sum(1))
    return f"{KEY_NAMES[root]} {mode}" if sure >= 0.6 else None


SPLIT_MODEL = "Kim_Vocal_2.onnx"             # made for clean vocals


def separate(path: str, report=lambda text: None) -> tuple[np.ndarray, np.ndarray, int]:
    """(vocals, music, sample rate). With "Fast vocal separation" installed: that one, it also computes on AMD and Intel graphics
    cards; else Demucs, which without an NVIDIA card computes on the processor."""
    import shutil
    import soundfile as sf
    from services import revoice
    py = os.environ.get("AMS_SEP_PYTHON")
    if py and os.path.exists(py):
        folder = None
        try:
            from api.routes.stems import StemSplitRequest, run_mdx
            files = run_mdx(StemSplitRequest(filePath=path, model="mdx_vocals"), lambda pct, text=None: report(f"separating the vocals from the music: {int(pct)} %"),
                            model=SPLIT_MODEL)
            folder = os.path.dirname(files["vocals"])
            v, sr = sf.read(files["vocals"], dtype="float32", always_2d=True)
            m, msr = sf.read(files["instrumental"], dtype="float32", always_2d=True)
            if sr == msr:
                n = min(len(v), len(m))
                return v[:n], m[:n], sr
        except Exception as e:  # noqa: BLE001 - not usable here: the other way
            print(f"[remix] fast vocal separation: {getattr(e, 'detail', e)}; Demucs separates the vocals", flush=True)
        finally:
            if folder and os.path.basename(folder).startswith("stems_"):
                shutil.rmtree(folder, ignore_errors=True)
    return revoice.separate_cached(path)


def prepare(path: str, mode: str, bpm: float | None, seconds: float | None, out_wav: str, report=lambda text: None, stems=None, grid=None, semitones: int = 0, tracker=None,
            style: str = "") -> dict:
    """Writes what the music model hears (`out_wav`) and says how the remix is laid out: bpm, seconds, key, warnings."""
    import soundfile as sf
    from services import beats, revoice
    from services.samples import analyze
    if mode not in MODES:
        raise ValueError("Unknown remix mode: %s" % mode)
    warnings: list[str] = []
    report("separating the vocals from the music (once per song)")
    vocals, music, sr = (stems or separate)(path, report)
    if mode == "keep" and not revoice._has_vocals(vocals, music):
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
    x = {"keep": vocals, "sing": vocals + music, "none": music}[mode]
    bar, length = 240 / target, len(x) / sr
    times, one = beat_times(found, tracked, counted, length)
    starts = times[one::4]                                               # of every bar, in the song
    count = max(1, int(np.sum(starts < length - 0.25 * 240 / counted)))
    starts = np.concatenate([starts, starts[-1] + 240 / counted * np.arange(1, 3)])[: count + 1]
    first = one * 60 / target                                            # bar 0 once every beat lies on the grid
    if mode == "keep" and found.get("bpm"):
        before = phrase_start(bar_levels(music, sr, starts))              # bar 0 is the start of a phrase then, maybe before the file starts
        starts = np.concatenate([starts[0] - 240 / counted * np.arange(before, 0, -1), starts])
        first, count = first - before * bar, count + before
    level = lambda k: float(np.sqrt(np.mean(vocals[max(0, int(starts[k] * sr)): max(1, int(starts[k + 1] * sr) + 1)] ** 2) + 1e-12))  # noqa: E731
    sung = np.array([level(k) for k in range(count)])
    top = float(np.percentile(sung, 90))
    sung = np.where(sung > 0.12 * top, sung / max(top, 1e-9), 0.0)
    want = bars_for(seconds, target) if seconds else int(np.ceil(count / BLOCK)) * BLOCK
    want = min(want, int(600 / bar) // BLOCK * BLOCK)                    # the engine makes ten minutes at most
    plan = layout(sung.tolist(), want)
    report("bringing the song to the new tempo")
    x = to_grid(x, sr, times, 60 / target, semitones if mode == "keep" else 0)
    y = lay_out(x, sr, first, bar, plan)
    if mode == "keep":
        report("finding the key of the vocals")
    key = key_name(x, sr) if mode == "keep" else None
    peak = float(np.abs(y).max()) if len(y) else 0.0
    if peak > 0.98:
        y = y * (0.98 / peak)
    sf.write(out_wav, y, sr, subtype="PCM_16")
    heard, drums, kicks = out_wav, {}, []                              # heard: what the model works from
    if mode == "keep":
        from services import club_drums
        name = club_drums.kit_for(style)
        root = os.path.splitext(out_wav)[0]
        beat = np.zeros_like(y)
        for g in club_drums.GROUPS:                                      # one after the other: six minutes are a lot of memory
            part, kicks = club_drums.render(name, target, [b is not None and sung[b] > 0 for b in plan], sr, g)
            if part.any():
                drums[g] = f"{root}_{g.lower()}.flac"
                sf.write(drums[g], np.clip(part * DRUM_LEVEL, -1, 1), sr, subtype="PCM_16")
                beat[: len(part)] += part[: len(beat)]
        heard = root + "_heard.wav"
        both = y + beat * (min(1.0, 3 * float(revoice._rms(y))))
        sf.write(heard, both * min(1.0, 0.95 / float(np.abs(both).max())), sr, subtype="PCM_16")
    return {"mode": mode, "wav": out_wav, "heard": heard, "drums": drums, "kicks": kicks, "bpm": int(round(target)), "tempo": target, "song_bpm": own, "seconds": len(y) / sr, "key": key, "bars": want, "warnings": warnings}


def even(voice: np.ndarray, sr: int) -> np.ndarray:
    """Loud and soft words closer together, so the vocals stay on top of a dense club track (3:1 above the usual level)."""
    from services.revoice import _curve, _rms
    now = _curve(voice.mean(1), sr, 0.03)
    over = np.maximum(now / (0.6 * _rms(voice)), 1.0)
    return (voice * (over ** (-2 / 3))[:, None]).astype(np.float32)


def finish(music_wav: str, plan: dict) -> dict[str, str]:
    """keep: bass and synths of the model, the drums of the app and the original vocals, all on one grid. Writes over `music_wav`.
    Returns the tracks it is made of (name → file, all from bar 1 and as loud as in the remix), for the Studio."""
    if plan["mode"] != "keep":
        return {}
    import soundfile as sf
    from services import club_drums
    from services.library import resample
    from services.revoice import _rms, limit
    music, sr = sf.read(music_wav, dtype="float32", always_2d=True)
    if music.shape[1] == 1:
        music = np.repeat(music, 2, 1)

    def load(path: str) -> np.ndarray:
        x, xsr = sf.read(path, dtype="float32", always_2d=True)
        x = resample(x, xsr, sr) if xsr != sr else x
        return np.pad(x, ((0, max(0, len(music) - len(x))), (0, 0)))[: len(music)]
    root, tracks = os.path.splitext(music_wav)[0], {}

    def track(name: str, x: np.ndarray) -> np.ndarray:
        tracks[name] = f"{root}_{name.lower().replace(' ', '_')}.flac"
        sf.write(tracks[name], np.clip(x, -1, 1), sr, subtype="PCM_16")
        return x
    music = club_drums.duck(music * (MUSIC_LEVEL / _rms(music)), sr, plan["kicks"])
    voice = even(load(plan["wav"]), sr)
    voice = track("Vocals", voice * (VOICE_LEVEL / _rms(voice)))
    beat = 60 / plan["tempo"]
    out = track("Bass and synths", music).copy()
    for name, path in plan["drums"].items():
        out += track(name, load(path))
    for delay, gain in ((0.0, 1.0), (beat * 0.5, 0.08), (beat * 0.75, 0.05)):           # dry, with a little echo in time
        at = int(round(delay * sr))
        out[at:] += voice[: len(voice) - at] * gain
    sf.write(music_wav, limit(np.tanh(out * 0.9) / np.tanh(0.9), sr), sr, subtype="PCM_16")
    return tracks


DRUM_LEVEL = 0.62                          # the kick reaches this peak
MUSIC_LEVEL = 0.17                         # loud parts of bass and synths (RMS)
VOICE_LEVEL = 0.15                         # the sung parts (RMS)
