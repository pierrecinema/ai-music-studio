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
TRACKS = "DRUMS | BASS | SYNTH"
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

BROKEN = re.compile(r"\b(drum ?(and|&|n) ?bass|dnb|jungle|dubstep|reggaeton|dembow|hip ?hop|trap|lo-?fi|breakbeat|breaks|garage|moombahton)\b", re.I)


def straight(prompt: str) -> bool:
    """Is this a style with a kick on every beat? Broken beats must not get one as their guide."""
    return not BROKEN.search(prompt or "")


def with_kick(voice: np.ndarray, sr: int, bpm: float) -> np.ndarray:
    """What the model hears: the vocals and a plain kick on every beat. Vocals alone say little about the beat, above all where nobody
    sings: the new music then left its tempo now and then. (27.12.2026: with the kick it stayed within 5 ms from start to end.)
    The kick is not in the result, the model makes its own."""
    from services.revoice import _rms
    t = np.arange(int(0.25 * sr)) / sr
    kick = np.sin(2 * np.pi * (50 * t + 2 * (1 - np.exp(-t * 30)))) * np.exp(-t * 14)
    fade = max(1, int(0.001 * sr))
    kick[:fade] *= np.linspace(0, 1, fade)
    kick = (kick * min(0.5, 2.5 * float(_rms(voice))))[:, None].astype(np.float32)
    y = voice.copy()
    for k in range(int(np.ceil(len(y) / sr * bpm / 60))):
        a = int(round(k * 60 / bpm * sr))
        y[a:a + len(kick)] += kick[: max(0, len(y) - a)]
    return np.clip(y, -1, 1)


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


def prepare(path: str, mode: str, bpm: float | None, seconds: float | None, out_wav: str, report=lambda text: None, stems=None, grid=None, semitones: int = 0,
            guide: bool = False) -> dict:
    """Writes what the music model hears (`out_wav`) and says how the remix is laid out: bpm, seconds, key, warnings."""
    import soundfile as sf
    from services import revoice
    from services.samples import analyze
    if mode not in MODES:
        raise ValueError("Unknown remix mode: %s" % mode)
    warnings: list[str] = []
    report("finding the tempo of the song")
    found = grid or analyze(path)
    own = float(found.get("bpm") or 0)
    if not own:
        own = float(bpm or 120)
        warnings.append("No clear beat was found in the song: its vocals may not sit exactly on the new beat.")
    elif found.get("steady") is False:
        warnings.append("The tempo of the song is not steady (live playing?): its vocals may drift a little against the new beat.")
    target = float(bpm or round(own))
    counted = matching_tempo(own, target)
    ratio = counted / target
    if not 0.7 <= ratio <= 1.4:
        warnings.append("The new tempo (%d BPM) is far from the song (%d BPM): the vocals can sound stretched." % (round(target), round(own)))
    report("separating the vocals from the music (once per song)")
    vocals, music, sr = (stems or separate)(path, report)
    if mode == "keep" and not revoice._has_vocals(vocals, music):
        raise RuntimeError("The song has no vocals to keep. Choose “No vocals” for this song.")
    x = {"keep": vocals, "sing": vocals + music, "none": music}[mode]
    old_bar, bar = 240 / counted, 240 / target
    first = float(found.get("downbeat") or 0.0) % old_bar
    count = max(1, int(np.ceil((len(x) / sr - first) / old_bar - 0.25)))
    level = lambda k: float(np.sqrt(np.mean(vocals[int((first + k * old_bar) * sr): int((first + (k + 1) * old_bar) * sr) + 1] ** 2) + 1e-12))  # noqa: E731
    sung = np.array([level(k) for k in range(count)])
    top = float(np.percentile(sung, 90))
    sung = np.where(sung > 0.12 * top, sung / max(top, 1e-9), 0.0)
    want = bars_for(seconds, target) if seconds else int(np.ceil(count / BLOCK)) * BLOCK
    want = min(want, int(600 / bar) // BLOCK * BLOCK)                    # the engine makes ten minutes at most
    plan = layout(sung.tolist(), want)
    report("bringing the song to the new tempo")
    x = stretch(x, sr, ratio, semitones if mode == "keep" else 0)
    y = lay_out(x, sr, first * ratio, bar, plan)
    if mode == "keep":
        report("finding the key of the vocals")
    key = key_name(x, sr) if mode == "keep" else None
    peak = float(np.abs(y).max()) if len(y) else 0.0
    if peak > 0.98:
        y = y * (0.98 / peak)
    sf.write(out_wav, y, sr, subtype="PCM_16")
    heard = out_wav                                                      # what the model works from
    if mode == "keep" and guide:
        heard = os.path.splitext(out_wav)[0] + "_kick.wav"
        sf.write(heard, with_kick(y, sr, target), sr, subtype="PCM_16")
    return {"mode": mode, "wav": out_wav, "heard": heard, "bpm": int(round(target)), "tempo": target, "song_bpm": own, "seconds": len(y) / sr, "key": key, "bars": want, "warnings": warnings}


def kick_phase(x: np.ndarray, sr: int, bpm: float) -> tuple[float, bool]:
    """(how many seconds the kick of the new music lies after the grid the vocals were laid out on, -half .. half a beat; does it stay
    there from start to end). The tempo is known, so the rises of the bass are laid over each other beat by beat: that finds the kick
    within some milliseconds, where a general beat finder takes the hi-hat or a bass note between the beats for it."""
    from scipy.signal import butter, sosfiltfilt
    beat, hop, bins = 60 / bpm, int(sr * 0.004), 120
    mono = x.mean(1) if x.ndim > 1 else x
    low = sosfiltfilt(butter(4, [35, 120], "band", fs=sr, output="sos"), mono)
    n = len(low) // hop
    if n * hop < 8 * beat * sr:
        return 0.0, False
    level = np.sqrt((low[:n * hop].reshape(n, hop) ** 2).mean(1))
    window = np.hanning(7)
    level = np.convolve(level, window / window.sum(), "same")
    level = level / (np.percentile(level, 95) + 1e-9)
    rise = np.zeros(n)
    rise[5:] = np.maximum(level[5:] - level[:-5], 0)                      # within 20 ms
    at = (((np.arange(n) - 2) * hop / sr) % beat / beat * bins).astype(int) % bins
    away = np.minimum(np.arange(bins), bins - np.arange(bins)) * beat / bins
    smooth = np.fft.fft(np.exp(-0.5 * (away / 0.012) ** 2))

    def fold(a: int, b: int) -> tuple[float, float]:
        hits = np.bincount(at[a:b], rise[a:b], bins)
        top = int(np.real(np.fft.ifft(np.fft.fft(hits) * smooth)).argmax())
        near = hits[(np.arange(top - 8, top + 9)) % bins].sum() / (hits.sum() + 1e-9)
        return (top * beat / bins + beat / 2) % beat - beat / 2, float(near)
    shift, clear = fold(0, n)
    part = int(16 * beat * sr / hop)                                      # 4 bars
    parts = [fold(a, a + part) for a in range(0, max(1, n - part // 2), part)]
    off = [abs((p - shift + beat / 2) % beat - beat / 2) for p, c in parts if c > 0.2]        # a break without a kick says nothing
    held = sum(o < 0.04 for o in off)
    return shift, bool(clear > 0.22 and off and held >= 0.75 * len(off))


def even(voice: np.ndarray, sr: int) -> np.ndarray:
    """Loud and soft words closer together, so the vocals stay on top of a dense club track (3:1 above the usual level)."""
    from services.revoice import _curve, _rms
    now = _curve(voice.mean(1), sr, 0.03)
    over = np.maximum(now / (0.6 * _rms(voice)), 1.0)
    return (voice * (over ** (-2 / 3))[:, None]).astype(np.float32)


def finish(music_wav: str, plan: dict, log=print) -> str | None:
    """keep: the original vocals on the new music, exactly on its beat. Writes the result over `music_wav`. Returns a warning or None."""
    if plan["mode"] != "keep":
        return None
    import soundfile as sf
    from services.library import resample
    from services.revoice import _rms, limit
    music, sr = sf.read(music_wav, dtype="float32", always_2d=True)
    if music.shape[1] == 1:
        music = np.repeat(music, 2, 1)
    voice, vsr = sf.read(plan["wav"], dtype="float32", always_2d=True)
    if vsr != sr:
        voice = resample(voice, vsr, sr)
    shift, held = kick_phase(music, sr, plan["tempo"])
    log("[remix] the vocals move by %+.0f ms onto the beat of the new music" % (shift * 1000))
    voice = even(voice, sr)
    voice = voice * (VOICE_LEVEL * _rms(music) / _rms(voice))
    beat = 60 / plan["tempo"]
    out = music.copy()
    for delay, gain in ((0.0, 1.0), (beat * 0.5, 0.08), (beat * 0.75, 0.05)):           # dry, with a little echo in time
        at = int(round((shift + delay) * sr))
        a, b = max(0, at), min(len(out), at + len(voice))
        if b > a:
            out[a:b] += voice[a - at:b - at] * gain
    sf.write(music_wav, limit(out, sr), sr, subtype="PCM_16")
    return None if held else NOT_HELD


NOT_HELD = "The beat of the new music is not steady, so the vocals may not sit on it everywhere. Make the remix again: every take is different."
VOICE_LEVEL = 0.8                          # the sung parts against the loud parts of the music
