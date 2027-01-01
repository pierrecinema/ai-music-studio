"""Sing a finished song with a voice of the Vocal Editor (Create → "Singer (Vocal Editor)").

The music model sings with a voice of its own and cannot take a given voice. So the finished song is taken apart and its
vocals are turned into the chosen voice:
  1. Demucs separates the vocals from the music,
  2. Seed-VC (singing voice conversion, GPL-3; services/seedvc_worker.py) turns them into the chosen voice: words,
     melody and timing stay exactly as sung, only the voice changes,
  3. the new vocals, at the level of the old ones, are mixed with the music again.
The music model is asked for a singer of the same sex as the chosen voice (music_gen), so the conversion stays within
one voice range: a woman's vocals turned into a man sounded artificial (owner, 25.11.2026).
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

import numpy as np

from services import singer_env, soulx, voicecpp, voicetrain

SERVER = Path(__file__).resolve().parents[1]


def voice_info(voice: str) -> dict:
    try:
        info = json.load(open(soulx.voice_dir(voice) / "voice.json", encoding="utf-8"))
    except Exception:
        return {}
    if info.get("own") and not info.get("online") and "f0" not in info:
        info["f0"] = _add_pitch(voice)                  # a voice made before 1.0.160 has no pitch stored
    return info


def _add_pitch(voice: str) -> float:
    """the speaking pitch of an own voice from its reference, stored for the next time"""
    try:
        import soundfile as sf
        from services import myvoice
        d = soulx.voice_dir(voice)
        x, sr = sf.read(str(d / "prompt.wav"), dtype="float32", always_2d=True)
        f0 = round(float(myvoice.median_f0(x.mean(axis=1), sr)), 1)
        info = json.load(open(d / "voice.json", encoding="utf-8"))
        tmp = d / "voice.json.tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump({**info, "f0": f0}, f, ensure_ascii=False, indent=1)
        os.replace(tmp, d / "voice.json")
        return f0
    except Exception:  # noqa: BLE001
        return 0.0


def online_id(voice: str) -> str:
    """the ElevenLabs voice of an online voice, "" for a voice that is computed on this PC"""
    i = voice_info(voice)
    return str(i.get("online_id", "")) if i.get("online") == "elevenlabs" else ""


def problem_with(voice: str, song: bool = True) -> str | None:
    """why a song (or, song=False, plain vocals) cannot be turned into this voice now (None: it can)"""
    if online_id(voice):
        from services import elevenlabs
        if not elevenlabs.key():
            return elevenlabs.NO_KEY
        import importlib.util
        return None if not song or importlib.util.find_spec("demucs") else "The online voice needs the Stem Splitter: Settings → AI Engines."
    if not (soulx.voice_dir(voice) / "prompt.wav").exists():
        return f'There is no voice "{voice}" in the Vocal Editor.'
    return Converter.available()


def change(voice: str, source: str, out: str, steps, report, cancelled, move: int | None = None, singing: bool = False) -> str:
    """the vocals in `source` sung by `voice`: at ElevenLabs for an online voice, else with Seed-VC on this PC.
    `move`: semitones from rap_shift(), or with `singing` from song_fit(); None = only whole octaves (auto_shift)"""
    el = online_id(voice)
    if el:
        from services import elevenlabs
        return elevenlabs.convert(source, el, out, report, cancelled, max(-12, min(12, voice_shift(voice) + (move or 0))))
    return converter.convert(source, str(soulx.voice_dir(voice) / "prompt.wav"), out, steps, False, report, cancelled,
                             max(-12, min(12, voice_shift(voice) + (auto_shift(source, voice) if move is None else move))),
                             sung_training(voice) if (move is None or singing) and is_sung(source) else 1.0)


SUNG_TRAINING = 0.5         # The training is made of speech, far below the height of singing. At its full strength sung notes got
                            # hoarse (measured 24.12.2026: harmonic part 0.50, half strength 0.58, the original singer 0.57)


def sung_training(voice: str) -> float:
    """how strongly the training of this voice works on singing: as measured for it (services/voicefit.py), else SUNG_TRAINING"""
    try:
        return max(0.0, min(1.0, float(voice_info(voice)["fit"]["strength"])))
    except (KeyError, TypeError, ValueError):
        return SUNG_TRAINING


def is_sung(source: str) -> bool:
    import soundfile as sf
    from services import singstyle
    try:
        x, sr = sf.read(source, dtype="float32", always_2d=True)
        return not singstyle.sounds_rapped(singstyle.notes(x, sr))
    except Exception:  # noqa: BLE001 - then as trained
        return False


def voice_name(voice: str) -> str:
    return voice_info(voice).get("singer") or voice


def quick_card() -> bool:
    """is the voice exchange known to run on a graphics card here? CUDA, or a card of AMD / Intel that passed the check of
    services/seedvc_gpu.py (its verdict says how long a piece of 30 s takes)"""
    try:
        from services.hardware_detect import get_profile
        if get_profile().torch_device == "cuda":
            return True
    except Exception:  # noqa: BLE001
        pass
    if voicecpp.ready():
        return True
    try:
        v = json.loads((Path(os.environ["AMS_SEEDVC_DIR"]) / "models" / "onnx" / "verdict.json").read_text(encoding="utf-8"))
        return bool(v.get("diffusion")) and float(v.get("cost", 0)) < 120
    except Exception:  # noqa: BLE001 - not tried yet
        return False


def default_steps() -> int:
    """diffusion steps when the user left the quality on Auto: 25 on a graphics card; on the processor 10 (the Seed-VC authors
    name 4 to 10 as fastest): every step costs about the same on the processor, so 10 are 2.5 times quicker than 25"""
    return 25 if quick_card() else 10


def preview_steps(wanted: int = 25) -> int:
    """the listening clips: as good as the whole song where a graphics card does it, else fewer steps"""
    return wanted if quick_card() else min(wanted, PREVIEW_STEPS)


def voice_shift(voice: str) -> int:
    """the octave (-12, 0 or 12 semitones) that the user set for a voice of My Voice. Only whole octaves: the vocals are moved and
    the music is not, so any other step puts the singing out of key (a value stored by 1.0.158 is rounded to the octave)"""
    try:
        return max(-12, min(12, 12 * round(int(voice_info(voice).get("shift", 0)) / 12)))
    except Exception:  # noqa: BLE001
        return 0


SUNG_FROM, SUNG_TO = 1, 17  # semitones above the speaking pitch: singing in between stays where it is. An octave down that ends
                            # near the speaking pitch sounds like a vocoder (24.12.2026: a voice of 103 Hz, singing at 196 Hz)


HIGH, LOWEST = 10, 140.0   # From 10 semitones above the speaking pitch on little of a voice is left. An octave down it was much more like its
                           # owner (25.12.2026: a woman who speaks at 151 Hz, singing at 293 and at 146 Hz: 0.69 and 0.80, and by ear too),
                           # but only when it does not end below about 140 Hz (see the vocoder above)


def octave(above: float, f0v: float) -> int:
    """the octave (-12, 0, 12) for singing that lies `above` semitones over the speaking pitch `f0v` (Hz)"""
    if above > SUNG_TO or (above >= HIGH and f0v * 2 ** ((above - 12) / 12) >= LOWEST):
        return -12
    return 12 if above < SUNG_FROM else 0


def auto_shift(source: str, voice: str) -> int:
    """The octave that brings the song near the range of an own voice: 0 for the built-in voices and when a pitch is unknown.
    Only whole octaves, or the vocals would be out of key with the music. People sing higher than they speak."""
    try:
        f0v = float(voice_info(voice).get("f0", 0))
        if not f0v:
            return 0
        import soundfile as sf
        from services import myvoice
        x, sr = sf.read(source, dtype="float32", always_2d=True)
        f0s = myvoice.median_f0(x.mean(axis=1), sr, every=4)
        if not f0s:
            return 0
        above = 12 * np.log2(f0s / f0v)
        return octave(float(above), f0v)
    except Exception:  # noqa: BLE001
        return 0


LIKE_YOU = 6.5              # Semitones above the speaking pitch where an own voice was most like its owner and still sang well (24.12.2026:
                            # a song at 6.5 was "so good", at 11 to 13 clearly less like them, near 0 it sounded like a vocoder)
FIT_MAX = 4                 # the music of a new song is moved by at most this much


def song_fit(voice: str, vocals: np.ndarray, sr: int) -> tuple[int, int] | None:
    """For a NEW song: (semitones for the music, semitones for the vocals) that bring its singing to the height where an own voice
    sounds most like its owner. The music and the vocals differ only by whole octaves, so the song stays in tune. The music model
    can hardly be told how high it sings (measured: 'deep' or 'low register' change 1 to 2 semitones). None: leave it as it is -
    a built-in voice, an octave set by the user, an unknown pitch, or nothing to gain."""
    from services import singstyle
    try:
        f0v = float(voice_info(voice).get("f0", 0))
        if not f0v or voice_shift(voice) or online_id(voice):
            return None
        m = singstyle.notes(vocals, sr)
        m = m[m > 0]
        if len(m) < 50:
            return None
        above = float(np.median(m)) - (12 * np.log2(f0v / 440) + 69)

        if above <= SUNG_TO and octave(above, f0v) < 0:
            print(f"[revoice] new song: sung {above:.1f} semitones above the speaking voice, vocals an octave lower", flush=True)
            return 0, -12

        def cost(music: int, up: int) -> float:
            at = above + music + up
            bad = (up < 0 and at < 5) or abs(music + up) > 12
            return abs(at - LIKE_YOU) + 0.35 * abs(music) + (99 if bad else 0)
        best = min(((s, o) for s in range(-FIT_MAX, FIT_MAX + 1) for o in (-12, 0, 12)), key=lambda q: cost(*q))
        now = above + octave(above, f0v)
        if not best[0] or abs(now - LIKE_YOU) - cost(*best) < 1.5:
            return None
        print(f"[revoice] new song: sung {above:.1f} semitones above the speaking voice, music moved by {best[0]}, vocals by {sum(best)}", flush=True)
        return best[0], sum(best)
    except Exception as e:  # noqa: BLE001 - only a better height: without it as before
        print(f"[revoice] the height of the song could not be found out: {e}", flush=True)
        return None


CALLED_LEAST = 40           # voiced pieces of 20 ms: a countdown has only 1 to 3 s of voice in all
CALLED_MOST = 12            # The music models call out far above a speaking voice (measured 31.12.2026: 16 to 22 semitones above a low
                            # man's voice). change() moves a voice by an octave at most; people call higher than they speak anyway


def rap_shift(voice: str, vocals: np.ndarray, sr: int, words: str, lyrics: str = "") -> int | None:
    """Semitones that bring a rapped, spoken or called out song to the height of an own voice (`words`: prompt and tags of the
    song). None when the song is sung, has a sung part, or a pitch is unknown: then the singing has to stay in the key of the music."""
    from services import singstyle
    try:
        f0v = float(voice_info(voice).get("f0", 0))
        called = singstyle.says_called(words) or singstyle.counts_down(lyrics)
        if not f0v or not (called or singstyle.says_rap(words)):
            return None
        m = singstyle.notes(vocals, sr)
        if not singstyle.sounds_rapped(m, CALLED_LEAST if called else 100):
            print("[revoice] the song has sung parts: it stays in its key", flush=True)
            return None
        n = int(round(12 * np.log2(f0v / 440) + 69 - float(np.median(m[m > 0]))))
        if abs(n) > (30 if called else 12):                 # not a height a voice is moved by: something was measured wrong
            return None
        most = CALLED_MOST if called else 8
        n = max(-most, min(most, n))
        print(f"[revoice] {'spoken or called out' if called else 'rap'}: moved by {n} semitones to the height of the voice", flush=True)
        return n
    except Exception as e:  # noqa: BLE001 - only a finer pitch: without it as before
        print(f"[revoice] the way of singing could not be found out: {e}", flush=True)
        return None


def sex_shift(voice: str, vocals: np.ndarray, sr: int, words: str = "", gender: str = "") -> int | None:
    """In a song with a man and a woman a voice may get singing that is far from its range: both sing a part together, or the music model
    let the wrong one sing. Then it is moved by an octave, rap to the usual height. None for own voices (auto_shift() knows their pitch)
    and when it fits."""
    from services import singstyle
    try:
        gender = gender or voice_gender(voice)
        if gender not in ("male", "female") or float(voice_info(voice).get("f0", 0) or 0):
            return None
        m = singstyle.notes(vocals, sr)
        if (m > 0).sum() < 50:
            return None
        hz = 440 * 2 ** ((float(np.median(m[m > 0])) - 69) / 12)
        if singstyle.says_rap(words) and singstyle.sounds_rapped(m):
            n = int(round(12 * np.log2((115 if gender == "male" else 195) / hz)))
            return max(-8, min(8, n)) if abs(n) > 3 else None
        return 12 if gender == "female" and hz < 175 else -12 if gender == "male" and hz > 280 else None
    except Exception as e:  # noqa: BLE001 - only a better height
        print(f"[revoice] the height of the singing could not be found out: {e}", flush=True)
        return None


TWO_LOW = 200.0             # Hz: singing below is in the height of a man, above in that of a woman


def _sung_hz(vocals: np.ndarray, sr: int) -> float:
    """the middle height of the singing in Hz, 0 when there is too little"""
    from services import singstyle
    m = singstyle.notes(vocals, sr)
    return 440 * 2 ** ((float(np.median(m[m > 0])) - 69) / 12) if (m > 0).sum() >= 25 else 0.0


def together_shift(gender: str, vocals: np.ndarray, sr: int) -> int | None:
    """A man and a woman who sing a part together get the same singing. At the same height their voices melt into one (the owner heard
    only the woman, and too low, 1.1.2027), so they sing an octave apart, each in the own range."""
    try:
        hz = _sung_hz(vocals, sr)
        if gender not in ("male", "female") or not hz:
            return None
        return (12 if hz < TWO_LOW else 0) if gender == "female" else (0 if hz < TWO_LOW else -12)
    except Exception as e:  # noqa: BLE001 - only a better height
        print(f"[revoice] the height of the singing could not be found out: {e}", flush=True)
        return None


def duet_shift(voice: str, gender: str, vocals: np.ndarray, sr: int) -> int | None:
    """Alone in a duet an own woman's voice stays in the height of a woman: auto_shift() would take high singing down an octave, which is
    more like her but sounds like a man beside a man's voice. None: nothing to say."""
    try:
        if gender != "female" or not float(voice_info(voice).get("f0", 0) or 0):
            return None
        hz = _sung_hz(vocals, sr)
        return None if not hz else 12 if hz < 175 else 0 if hz < 520 else None
    except Exception as e:  # noqa: BLE001 - only a better height
        print(f"[revoice] the height of the singing could not be found out: {e}", flush=True)
        return None


def voice_gender(voice: str) -> str:
    """'male' / 'female' / '' of a built-in voice"""
    return voice_info(voice).get("gender", "")


def voice_words(voice: str) -> str:
    """'deep' / 'low' / 'high' for an own voice (from the speaking pitch), '' for a middle one, a built-in voice or an unknown
    pitch. The music model gets it with the sex, so that its singer is near the voice from the start and less has to be changed."""
    try:
        info = voice_info(voice)
        f0 = float(info.get("f0", 0))
    except Exception:  # noqa: BLE001
        return ""
    if f0 <= 0:
        return ""
    if info.get("gender") == "male":
        return "deep" if f0 < 105 else "high" if f0 > 135 else ""
    if info.get("gender") == "female":
        return "low" if f0 < 185 else "high" if f0 > 225 else ""
    return ""


# ── the steps ──────────────────────────────────────────────────────────────────────────────────────────────────

def separate(path: str, drums: list | None = None) -> tuple[np.ndarray, np.ndarray, int]:
    """(vocals, music, sample rate) of a song, both (samples, 2). `drums`: a list that gets the drums, which are also in the music"""
    import soundfile as sf
    import torch
    import torchaudio
    from demucs.apply import apply_model
    from demucs.pretrained import get_model
    from services.resource_profile import demucs_segment, resources
    model = get_model("htdemucs")
    data, sr = sf.read(path, dtype="float32", always_2d=True)
    wav = torch.from_numpy(data.T.copy())
    if wav.shape[0] == 1:
        wav = wav.repeat(2, 1)
    wav = torchaudio.functional.resample(wav, sr, model.samplerate)
    ref = wav.mean(0)
    mean, std = ref.mean(), ref.std() + 1e-8
    res = resources()
    device = "cuda" if torch.cuda.is_available() else "cpu"
    with torch.no_grad():
        try:
            out = apply_model(model, ((wav - mean) / std)[None], device=device, segment=demucs_segment(model, res.demucs_segment_s),
                              num_workers=res.demucs_jobs)[0]
        except RuntimeError:                       # out of GPU memory: the processor
            out = apply_model(model, ((wav - mean) / std)[None], device="cpu", segment=demucs_segment(model, res.demucs_segment_s),
                              num_workers=res.demucs_jobs)[0]
    out = out * std + mean
    vocals = out[model.sources.index("vocals")]
    music = out.sum(0) - vocals
    if drums is not None:
        drums.append(out[model.sources.index("drums")].T.numpy())
    return vocals.T.numpy(), music.T.numpy(), model.samplerate


def _rms(x: np.ndarray) -> float:
    """the level of the sung parts (not the pauses)"""
    x = x.mean(1) if x.ndim > 1 else x
    win = 2048
    n = len(x) // win
    if n == 0:
        return float(np.sqrt(np.mean(x ** 2)) + 1e-9)
    e = np.sqrt((x[: n * win].reshape(n, win) ** 2).mean(1))
    loud = e[e > np.percentile(e, 60)]
    return float(np.mean(loud) + 1e-9) if len(loud) else float(np.mean(e) + 1e-9)


def _curve(x: np.ndarray, sr: int, seconds: float) -> np.ndarray:
    """the level of `x` over time, smoothed over `seconds` (one value per sample)"""
    from scipy.ndimage import uniform_filter1d
    return np.sqrt(np.maximum(uniform_filter1d(x.astype(np.float64) ** 2, max(1, int(seconds * sr)), mode="nearest"), 0)) + 1e-9


def follow(voice: np.ndarray, sr: int, old_vocals: np.ndarray) -> np.ndarray:
    """The new `voice` (one channel), line by line as loud as the vocals it replaces. One level for the whole song was not enough: the
    voice exchange makes some lines softer and others louder (27.12.2026, a rock song: from 7 dB below to 3 dB above the original).
    The level is taken over more than a second, so the notes keep their own dynamics; pauses keep the level of the lines around them."""
    from scipy.ndimage import uniform_filter1d
    voice = voice * (_rms(old_vocals) / _rms(voice))
    m = min(len(voice), len(old_vocals))
    if m < sr:
        return voice
    o = old_vocals[:m]
    was = _curve(o if o.ndim == 1 else o.mean(1), sr, 1.2)                      # the middle, as in _rms: width is widen()'s job
    now = _curve(voice[:m], sr, 1.2)
    at = np.arange(0, m, max(1, sr // 100))
    sung = at[(was[at] > 0.12 * np.percentile(was, 90)) & (now[at] > 0.12 * np.percentile(now, 90))]
    if not len(sung):
        return voice
    db = np.interp(at, sung, np.clip(20 * np.log10(was[sung] / now[sung]), -9, 9))
    db = np.interp(np.arange(len(voice)), at, uniform_filter1d(db, 50, mode="nearest"))          # half a second: no jumps
    return (voice * 10 ** (db / 20)).astype(np.float32)


def widen(voice: np.ndarray, sr: int, old_vocals: np.ndarray) -> np.ndarray:
    """A stereo signal (samples, 2) from the one-channel `voice`, as wide as the vocals it replaces at every moment: their doubles,
    choirs and room are lost in the voice exchange. The width is a short room made of the new voice only (the old voice must not be
    heard), left and right opposite, so nothing changes for a listener in mono. Dry vocals in the middle stay as they are."""
    from scipy.signal import fftconvolve
    mid = np.repeat(voice[:, None], 2, axis=1)
    if old_vocals.ndim < 2 or old_vocals.shape[1] < 2 or not len(voice):
        return mid
    n = len(voice)
    old = np.zeros((n, 2), np.float32)
    m = min(n, len(old_vocals))
    old[:m] = old_vocals[:m, :2]
    was_side, was_mid = _curve((old[:, 0] - old[:, 1]) / 2, sr, 1.0), _curve((old[:, 0] + old[:, 1]) / 2, sr, 1.0)
    t = np.arange(int(0.28 * sr)) / sr
    room = np.random.default_rng(7).standard_normal(len(t)) * np.exp(-t / 0.06) * np.minimum(1.0, t / 0.004)
    room = np.concatenate([np.zeros(int(0.011 * sr)), room])                 # the first echo comes after 11 ms
    side = fftconvolve(voice, room)[:n]
    slow = int(0.0012 * sr)                                                  # no width in the bass: about 130 Hz and below
    side = side - fftconvolve(side, np.ones(6 * slow) / (6 * slow), mode="same")
    now = _curve(side, sr, 1.0)
    want = np.minimum(was_side / was_mid, 0.6) * _curve(voice, sr, 1.0)      # wider than this sounds hollow
    gain = np.where(was_mid + was_side > 1e-4, np.minimum(want / now, 0.6 * _rms(voice) / _rms(side) * 2), 0.0)
    side = (side * gain).astype(np.float32)
    return mid + np.stack([side, -side], 1)


def limit(x: np.ndarray, sr: int, top: float = 0.98) -> np.ndarray:
    """Only the peaks above `top` are turned down, for some milliseconds: the song keeps its loudness (before, one loud note of the
    new voice made the whole song quieter)."""
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    peak = np.abs(x).max(1)
    if not len(peak) or float(peak.max()) <= top:
        return x
    w = max(3, int(0.006 * sr)) | 1
    need = np.minimum(1.0, top / np.maximum(peak, 1e-9))
    gain = uniform_filter1d(minimum_filter1d(need, w, mode="nearest"), w, mode="nearest")      # never above what a peak needs
    return np.clip(x * gain[:, None], -top, top).astype(np.float32)


def mix(music: np.ndarray, sr: int, new_vocals: np.ndarray, vsr: int, old_vocals: np.ndarray) -> np.ndarray:
    """the new vocals on the music: line by line as loud and as wide as the ones they replace"""
    if vsr != sr:
        from services.library import resample       # soxr, or scipy where librosa is not installed
        new_vocals = resample(new_vocals, vsr, sr)
    v = new_vocals[:, 0] if new_vocals.ndim > 1 else new_vocals
    v = widen(follow(v, sr, old_vocals), sr, old_vocals)
    out = music.copy()
    n = min(len(out), len(v))
    out[:n] += v[:n]
    return limit(out, sr)


def _has_vocals(vocals: np.ndarray, music: np.ndarray) -> bool:
    return _rms(vocals) > 0.01 and _rms(vocals) > 0.05 * _rms(music)


# ── the Seed-VC worker ─────────────────────────────────────────────────────────────────────────────────────────

class Converter:
    """one long-running Seed-VC process (models loaded once); requests one at a time"""

    def __init__(self):
        self.proc: subprocess.Popen | None = None
        self.lock = threading.Lock()
        self.on_card = False

    @staticmethod
    def available() -> str | None:
        if not os.environ.get("AMS_SINGER_PYTHON") or not os.path.exists(os.environ["AMS_SINGER_PYTHON"]):
            return "The singer is not installed yet (Settings → AI Engines → Singer)."
        d = os.environ.get("AMS_SEEDVC_DIR")
        if not d or not os.path.exists(os.path.join(d, "repo", "inference.py")):
            return "The voice exchange is not installed yet (Settings → AI Engines → Voice exchange)."
        return None

    def _start(self, report, cancelled=lambda: False) -> None:
        if self.proc and self.proc.poll() is None:
            return
        singer_env.repair(report, cancelled)
        if cancelled():
            raise RuntimeError("Cancelled")
        d = os.environ["AMS_SEEDVC_DIR"]
        report("Loading the voice exchange (once, up to a few minutes)")
        env = {**os.environ, "PYTHONUTF8": "1", "HF_HUB_OFFLINE": "1", "HF_HOME": os.path.join(d, "hf")}
        self.proc = subprocess.Popen([os.environ["AMS_SINGER_PYTHON"], "-u", str(Path(__file__).with_name("seedvc_worker.py")),
                                      os.path.join(d, "repo"), os.path.join(d, "models")], stdin=subprocess.PIPE,
                                     stdout=subprocess.PIPE, stderr=None, text=True, encoding="utf-8", env=env, cwd=str(SERVER))
        while True:
            line = self.proc.stdout.readline()
            if not line:
                raise RuntimeError("The voice exchange stopped while loading (see the log).")
            msg = _json(line)
            if msg.get("ready"):
                return
            if msg.get("note", "").startswith("graphics card: "):
                self.on_card = "yes" in msg["note"]             # AMD / Intel (services/seedvc_gpu.py): shown in the progress
            if msg.get("note", "").startswith("preparing"):
                what = msg["note"].partition("graphics card: ")[2]          # getting its parts, trying Vulkan ...
                report("Preparing the voice exchange for the graphics card (once, a few minutes)" + (f": {what}" if what else ""))
            if msg.get("error"):
                raise RuntimeError(msg["error"])

    def convert(self, source: str, target: str, out: str, steps, auto_f0: bool, report, cancelled, shift: int = 0, strength: float = 1.0) -> str:
        """`report(text, fraction=None)`: fraction (0..1) is known while the diffusion steps run. `steps` may be a function
        (default_steps): it is asked once the worker is ready, because the first start is what finds out about the graphics card"""
        import soundfile as sf
        trained = voicetrain.trained_file(target)            # My Voice → Train the voice
        if trained and not voicetrain.valid(trained):
            print(f"[voice exchange] the training cannot be read: {trained}", file=sys.stderr, flush=True)
            trained = None
        if trained and strength < 1:
            trained = voicetrain.softer(trained, strength, CACHE / "refs")
        target = reference_clip(target)
        try:
            chunks = chunk_count(sf.info(source).duration, sf.info(target).duration)
        except Exception:  # noqa: BLE001
            chunks = 1
        with self.lock:
            voicecpp.wait_for_update(report, cancelled)
            if voicecpp.ready():                            # AMD under Windows: a program of its own, over Vulkan
                done = self._on_vulkan(source, target, out, steps() if callable(steps) else steps, auto_f0, chunks, report, cancelled, shift, trained)
                if done:
                    return done
            started = threading.Event()

            def watch() -> None:                            # Cancel also works while the models load or the card is tried
                while not started.wait(1):
                    if cancelled():
                        self.stop()
                        return
            threading.Thread(target=watch, daemon=True).start()
            try:
                self._start(report, cancelled)
            except Exception:
                if cancelled():
                    raise RuntimeError("Cancelled") from None
                raise
            finally:
                started.set()
            steps = steps() if callable(steps) else steps
            report("Changing the voice")
            chunk, last_step, t0 = 0, 0, time.time()
            self.proc.stdin.write(json.dumps({"source": source, "target": target, "out": out, "steps": steps, "auto_f0": auto_f0, "shift": shift, "trained": trained}) + "\n")
            self.proc.stdin.flush()
            while True:
                if cancelled():
                    self.stop()
                    raise RuntimeError("Cancelled")
                line = self.proc.stdout.readline()
                if not line:
                    self.proc = None
                    raise RuntimeError("The voice exchange stopped (see the log).")
                msg = _json(line)
                if "step" in msg:
                    if msg["step"] <= last_step:
                        chunk += 1                          # the steps start again: the next piece of the song
                    elif chunk == 0:
                        chunk = 1
                    last_step = msg["step"]
                    text, frac = progress_text(chunk, chunks, msg["step"], msg.get("of", 1), time.time() - t0)
                    report(("Graphics card · " if self.on_card else "") + text, frac)
                    continue
                if "stopped" in msg.get("note", ""):
                    self.on_card = False                        # out of memory or a driver reset: the processor goes on
                if msg.get("done"):
                    return msg["file"]
                if msg.get("error"):
                    raise RuntimeError(msg["error"])

    @staticmethod
    def _on_vulkan(source: str, target: str, out: str, steps: int, auto_f0: bool, chunks: int, report, cancelled, shift: int, trained: str | None = None) -> str | None:
        """with audio.cpp on the graphics card; None = it failed, the processor does it"""
        import soundfile as sf
        from services import voicepieces as vp
        report("Loading the voice exchange on the graphics card")
        try:
            x, sr = sf.read(source, dtype="float32", always_2d=True)
            x, long = x.mean(1), sf.info(target).duration
            pieces = vp.split(x, sr)
        except Exception:  # noqa: BLE001 - the program may still read it
            x, sr, long, pieces = None, 0, 0.0, [[]]
        plan = [(vp.take(x, sr, p), p) for p in pieces] if x is not None else [(None, [])]
        parts = [chunk_count(len(s) / sr, long) if s is not None else chunks for s, _ in plan]
        total, at, t0 = sum(parts), {"chunk": 0, "kept": 0}, time.time()

        def step(i: int, of: int) -> None:
            if i == 1:
                at["chunk"] += 1
                at.setdefault("t0", time.time())            # loading does not count for the time left
            elapsed, done = time.time() - at["t0"], (at["chunk"] - 1) + i / of
            # what an earlier run had finished does not make this one look quick
            text, frac = progress_text(at["chunk"], total, i, of, elapsed * done / max(1 / of, done - at["kept"]))
            report("Graphics card · " + text, frac)       # in front: the status bar cuts long lines
        new, rate, taken = None, 0, 0
        with tempfile.TemporaryDirectory() as tmp:
            for n, (samples, piece) in enumerate(plan):
                before, got, name = sum(parts[:n]), None, ""
                if samples is not None:
                    try:
                        name = vp.key(samples, sr, Path(target), Path(trained) if trained else None, steps, auto_f0, shift, voicecpp.BUILD)
                        got = vp.kept(name)
                    except OSError:
                        pass
                if got:
                    taken += 1
                    at["kept"] += parts[n]
                else:
                    src, made = source, out
                    if samples is not None:
                        src, made = os.path.join(tmp, f"{n}.wav"), os.path.join(tmp, f"{n}.new.wav")
                        sf.write(src, samples, sr, subtype="PCM_16")
                    for attempt in (1, 2):                  # a stuck or restarted driver often works again with a fresh program
                        at["chunk"] = before
                        try:
                            voicecpp.convert(src, target, made, steps, auto_f0, step, cancelled, shift, trained)
                            break
                        except Exception as e:  # noqa: BLE001 - driver reset, out of memory ...
                            if cancelled():
                                raise RuntimeError("Cancelled") from None
                            print(f"[voice exchange] the graphics card failed (try {attempt} of 2, at part {at['chunk']}): {e}", file=sys.stderr, flush=True)
                            if attempt == 2:
                                report("The graphics card failed, the processor goes on (slower)")
                                return None
                            voicecpp.forgive()
                            report("The graphics card stopped answering, trying once more")
                    if samples is None:
                        return out
                    y, vsr = sf.read(made, dtype="float32", always_2d=True)
                    got = y.mean(1), vsr
                    if name:
                        vp.keep(name, *got)
                if new is None:
                    rate = got[1]
                    new = np.zeros(round(len(x) * rate / sr), np.float32)
                vp.put(new, got[0], rate, sr, piece)
                at["chunk"] = before + parts[n]
        sf.write(out, new, rate, subtype="FLOAT")
        print(f"[voice exchange] graphics card (Vulkan): {time.time() - t0:.0f} s, {steps} steps, {total} parts in {len(plan)} pieces"
              + (f", {taken} of them from before" if taken else "") + f", {sum(len(p) for p, _ in plan if p is not None) / (sr or 1):.0f} of {len(x) / sr:.0f} s", file=sys.stderr, flush=True)
        return out

    def stop(self) -> None:
        if self.proc and self.proc.poll() is None:
            self.proc.kill()
        self.proc = None


def _json(line: str) -> dict:
    try:
        return json.loads(line)
    except Exception:
        return {}


converter = Converter()


# ── one song, many voices: separate once, try voices on an excerpt ──────────────────────────────────────────────

CACHE = Path(os.environ.get("AMS_HOME", Path.home() / ".ai-music-studio")) / "revoice_cache"
EXCERPT_SECONDS = 12.0
PREVIEW_STEPS = 10      # fewer diffusion steps for the listening clips (25 take about 10 minutes per clip on a CPU)


REF_SECONDS = 20.0      # Seed-VC rounds the reference and the song into one window of 30 s: a shorter reference leaves more room for
                        # the song in every pass (a 25 s reference leaves 5 s, a 15 s one 15 s: about 3 times faster)
CONTEXT_SECONDS = 30.0


def reference_clip(path: str, seconds: float = REF_SECONDS) -> str:
    """The voice's reference, cut to the `seconds` with the most voice (a shorter file is used as it is). Cached."""
    import hashlib
    import soundfile as sf
    try:
        info = sf.info(path)
        if info.duration <= seconds + 0.5:
            return path
        st = os.stat(path)
        out = CACHE / "refs" / (hashlib.sha1(f"{os.path.abspath(path)}|{st.st_size}|{int(st.st_mtime)}|{seconds}".encode()).hexdigest()[:16] + ".wav")
        if out.exists():
            return str(out)
        data, sr = sf.read(path, dtype="float32", always_2d=True)
        a, b = pick_excerpt(data, sr, seconds)
        try:                                              # own voice with sung notes: they are at the start and stay in the reference
            sung = float(json.load(open(Path(path).parent / "voice.json", encoding="utf-8")).get("sung_seconds", 0))
        except Exception:  # noqa: BLE001
            sung = 0.0
        if sung >= 3:
            a, b = 0, min(len(data), int(seconds * sr))
        out.parent.mkdir(parents=True, exist_ok=True)
        sf.write(str(out), data[a:b], sr)
        return str(out)
    except Exception:  # noqa: BLE001 - the whole reference is fine too
        return path


def chunk_count(source_seconds: float, ref_seconds: float) -> int:
    """how many passes Seed-VC needs: every pass handles what is left of 30 s after the reference (at most 25 s of it is used)"""
    window = max(1.0, CONTEXT_SECONDS - min(ref_seconds, 25.0))
    return max(1, int(np.ceil(source_seconds / window)))


def progress_text(chunk: int, chunks: int, step: int, of: int, elapsed: float) -> tuple[str, float]:
    """(text for the screen, fraction 0..0.99) while the voice is changed: percent and, once there is a basis, the time left"""
    chunk, chunks, of = max(1, chunk), max(1, chunks), max(1, of)
    frac = min(0.99, ((chunk - 1) + step / of) / chunks)
    done = min(chunks * of, (chunk - 1) * of + step)
    # what is done, which part of the song, and which step of all of them
    text = f"Changing the voice: {int(frac * 100)} % · part {min(chunk, chunks)} of {chunks} · step {done} of {chunks * of}"
    if frac >= 0.04 and elapsed > 5:
        left = elapsed / frac * (1 - frac)
        text += f" · about {max(1, round(left / 60))} min left" if left >= 90 else f" · about {int(round(left / 10) * 10) or 10} s left"
    return text, frac


def separate_cached(path: str, split=None, kind: str = "", drums: list | None = None) -> tuple[np.ndarray, np.ndarray, int]:
    """separate() (or `split`, another way called `kind`), but only once per song: the vocals and the music are kept (the last 3 songs)
    for the next voice, and for going on after a crash. A song counts by what is in its file, not by its name."""
    import hashlib
    import shutil
    import soundfile as sf
    with open(path, "rb") as f:
        d = CACHE / hashlib.sha1(hashlib.sha1(f.read()).digest() + kind.encode()).hexdigest()[:16]
    try:
        hits = sf.read(str(d / "drums.wav"), dtype="float32", always_2d=True)[0] if drums is not None else None
        v, sr = sf.read(str(d / "vocals.wav"), dtype="float32", always_2d=True)
        m, _ = sf.read(str(d / "music.wav"), dtype="float32", always_2d=True)
        if drums is not None:
            drums.append(hits)
        return v, m, sr
    except Exception:  # noqa: BLE001 - not there yet
        pass
    vocals, music, sr = separate(path, drums) if drums is not None else (split or separate)(path)
    try:
        d.mkdir(parents=True, exist_ok=True)
        if drums:
            sf.write(str(d / "drums.wav"), drums[0], sr, subtype="FLOAT")
        sf.write(str(d / "vocals.wav"), vocals, sr, subtype="FLOAT")
        sf.write(str(d / "music.wav"), music, sr, subtype="FLOAT")
        olds = sorted((x for x in CACHE.iterdir() if x.is_dir() and x != d and x.name != "refs"), key=lambda x: x.stat().st_mtime, reverse=True)
        for x in olds[2:]:
            shutil.rmtree(x, ignore_errors=True)
    except Exception:  # noqa: BLE001 - no cache, no problem
        pass
    return vocals, music, sr


def pick_excerpt(vocals: np.ndarray, sr: int, seconds: float = EXCERPT_SECONDS) -> tuple[int, int]:
    """The `seconds` with the most singing (usually the chorus): (start, end) in samples. A short song is taken whole."""
    n = len(vocals)
    win = int(seconds * sr)
    if n <= win * 1.2:
        return 0, n
    hop = max(1, sr // 2)
    mono = np.abs(vocals.mean(1) if vocals.ndim > 1 else vocals)
    env = np.add.reduceat(mono, np.arange(0, n, hop))              # one value per half second
    k = max(1, int(seconds * 2))
    csum = np.concatenate([[0.0], np.cumsum(env)])
    best, at = -1.0, 0
    for i in range(0, len(env) - k + 1):
        v = csum[i + k] - csum[i]
        if v > best:
            best, at = v, i
    start = min(at * hop, n - win)
    return int(start), int(start + win)


def marked_excerpt(vocals: np.ndarray, sr: int, region) -> tuple[int, int]:
    """the part that the user marked (seconds from, to), kept inside the song and 3 to 30 s long: (start, end) in samples"""
    n = len(vocals)
    a = max(0, min(int(float(region[0]) * sr), n - min(n, 3 * sr)))
    b = min(n, max(int(float(region[1]) * sr), a + 3 * sr), a + 30 * sr)
    if np.abs(vocals[a:b]).max(initial=0.0) < 0.01:
        raise RuntimeError("There is no singing in the marked part. Mark another part of the song.")
    return a, b


def sing_with(voice: str, vocals: np.ndarray, music: np.ndarray, sr: int, steps=25, excerpt: tuple[int, int] | None = None,
              report=lambda p, t: None, cancelled=lambda: False, words: str = "", lyrics: str = "") -> np.ndarray:
    """The music with the vocals turned into `voice` (the whole song, or only the excerpt): (samples, 2) at rate `sr`."""
    import soundfile as sf
    problem = problem_with(voice)
    if problem:
        raise RuntimeError(problem)
    a, b = excerpt if excerpt else (0, len(vocals))
    v, m = vocals[a:b], music[a:b]
    with tempfile.TemporaryDirectory() as tmp:
        src, out = os.path.join(tmp, "vocals.wav"), os.path.join(tmp, "new.wav")
        sf.write(src, v, sr)
        change(voice, src, out, steps, lambda t, f=None: report(30 + int(62 * f) if f is not None else 30, t), cancelled,
               rap_shift(voice, vocals, sr, words, lyrics))
        new, vsr = sf.read(out, dtype="float32", always_2d=True)
    return mix(m, sr, new, vsr, v)


PAUSE = 0.6                 # seconds of silence between two parts that go to a voice together
EDGE = 0.12                 # a part is changed with this much around it, and fades over to the next voice


def turns(found: list[dict], voices: list[str]) -> list[tuple[float, float, str]]:
    """(start, end, voice) one after the other; neighbours with the same voice are one turn, parts that are not in the song are left out"""
    out: list[tuple[float, float, str]] = []
    for p in found:
        v = voices[p["part"]]
        if p["end"] - p["start"] < 0.5:
            continue
        start = out[-1][1] if out else 0.0                                # no hole where a part was left out
        if out and out[-1][2] == v:
            out[-1] = (out[-1][0], p["end"], v)
        else:
            out.append((start, p["end"], v))
    if out:
        out[-1] = (out[-1][0], max(out[-1][1], found[-1]["end"]), out[-1][2])
    return out


def sing_parts(vocals: np.ndarray, music: np.ndarray, sr: int, plan: list[tuple[float, float, str]], steps, report=lambda p, t: None,
               cancelled=lambda: False, words: str = "", lyrics: str = "", sex: dict[str, str] | None = None) -> np.ndarray:
    """The song with every turn of `plan` in its voice (or voices: services/duet.py); "" stays as the music model sang it. Each voice gets
    only what it has to sing, its turns behind each other: that is quicker, and an online voice costs only its own part."""
    import soundfile as sf
    from services import duet
    from services.library import resample
    n, edge, gap = len(vocals), int(EDGE * sr), int(PAUSE * sr)
    own = np.zeros(n, np.float32)                                         # how much of the model's own singing stays
    gone = np.zeros(n, np.float32)                                        # … and how much of it the new voices replace
    new_all = np.zeros(n, np.float32)
    who = duet.voices([v for _, _, v in plan])

    def window(a: float, b: float) -> tuple[int, int, np.ndarray]:
        """from, to and the fades of a turn: together with its neighbours always 1"""
        i, j = max(0, int(a * sr) - edge), min(n, int(b * sr) + edge)
        w = np.ones(j - i, np.float32)
        if a > 0:
            w[:2 * edge] = np.linspace(0, 1, 2 * edge, dtype=np.float32)[:len(w)]
        if b * sr < n - edge:
            w[-2 * edge:] = np.minimum(w[-2 * edge:], np.linspace(1, 0, 2 * edge, dtype=np.float32)[-len(w):])
        return i, j, w
    gender = {v: voice_gender(v) or (sex or {}).get(v, "") for v in who}      # `sex`: the place in the duet, for voices that do not say it
    duo = {"male", "female"} <= set(gender.values())
    todo: dict[tuple[str, bool], list] = {}                               # a voice alone and together with others: each in its height
    for a, b, x in plan:
        i, j, w = window(a, b)
        all_ = duet.team(x)                                               # together as loud as one
        pair = len(all_) > 1 and (duo or "" in all_)
        for v in all_:
            if v:
                # an octave lower a voice is heard less: a little more of it
                more = {"male": 1.15, "female": 0.82}.get(gender[v], 1.0) if pair and duo else 1.0
                todo.setdefault((v, pair), []).append((i, j, w * more / np.sqrt(len(all_))))
            else:
                own[i:j] += w / np.sqrt(len(all_))
        gone[i:j] += w * np.sqrt(sum(map(bool, all_)) / len(all_))
    whole, before = sum(j - i for t in todo.values() for i, j, _ in t) or 1, 0
    with tempfile.TemporaryDirectory() as tmp:
        for k, (v, pair) in enumerate(todo):
            src = np.concatenate([np.concatenate([vocals[i:j], np.zeros((gap, vocals.shape[1]), np.float32)]) for i, j, _ in todo[v, pair]])
            share = sum(j - i for i, j, _ in todo[v, pair]) / whole
            if _rms(src) < 1e-3:                                          # nobody sings there
                before += share
                continue
            a, b = os.path.join(tmp, f"{k}.wav"), os.path.join(tmp, f"{k}.new.wav")
            sf.write(a, src, sr)
            name = voice_name(v)
            move = together_shift(gender[v], src, sr) if pair else None
            sung = move is not None
            if move is None:
                move = rap_shift(v, src, sr, words, lyrics)
            if move is None and duo:
                move = duet_shift(v, gender[v], src, sr)
                sung = move is not None
            if move is None:
                move = sex_shift(v, src, sr, words, gender[v])
            print(f"[revoice] {name}{' together' if pair else ''}: {len(src) / sr:.0f} s, moved by {'auto' if move is None else move}", flush=True)
            change(v, a, b, steps, lambda t, f=None, at=before, s=share, who_=name: report(30 + int(62 * (at + s * (f or 0))), f"{who_} sings: {t}"), cancelled,
                   move, singing=sung)
            new, vsr = sf.read(b, dtype="float32", always_2d=True)
            new = new.mean(1)
            if vsr != sr:
                new = resample(new, vsr, sr)
            new = new * (_rms(src) / _rms(new))                           # the voices as loud as each other before mix() goes over the lines
            new = np.pad(new, (0, max(0, len(src) - len(new))))
            at = 0
            for i, j, w in todo[v, pair]:
                new_all[i:j] += new[at:at + j - i] * w
                at += j - i + gap
            before += share
    report(95, "Mixing the new voices with the music")
    return mix(music + vocals * own[:, None], sr, new_all, sr, vocals * gone[:, None])


def revoice_parts(path: str, voices: list[str], lyrics: str, language: str = "", steps=25, report=lambda p, t: None,
                  cancelled=lambda: False, words: str = "", sex: dict[str, str] | None = None, out: str = "") -> list[str]:
    """The song at `path` with a voice for each part of its lyrics (services/sections.py; the file is replaced, or `out` is written). `voices`: one for every
    part, "" = as the music model sang it. Returns the names of parts that are not in the song."""
    import soundfile as sf
    from services import sections
    from services import duet
    for v in duet.voices(voices):
        problem = problem_with(v)
        if problem:
            raise RuntimeError(problem)
    folder = sections.ensure(lambda t: report(2, t))
    if not folder:
        raise RuntimeError("The speech recognition that finds the verses could not be downloaded.")
    report(5, "Separating the vocals from the music")
    vocals, music, sr = separate_cached(path)
    if not _has_vocals(vocals, music):
        raise RuntimeError("The song has no vocals to sing with another voice.")
    report(20, "Finding the verses and choruses")
    heard = sections.listen(vocals, sr, folder, sections.LANGUAGES.get((language or "").lower()), lambda f: report(20 + int(10 * f), "Finding the verses and choruses"), cancelled)
    found, sure = sections.find(lyrics, heard, sections.loud(vocals, sr), len(vocals) / sr)
    print(f"[revoice] {sure:.0%} of the lyrics heard: " + ", ".join(f"{p['name'] or 'start'} {p['start']:.1f}-{p['end']:.1f}" for p in found), flush=True)
    if sure < sections.ENOUGH:
        raise RuntimeError("The app could not hear where the verses and choruses begin.")
    voices = (voices + [""] * len(found))[:max(len(voices), max(p["part"] for p in found) + 1)]
    plan = turns(found, voices)
    sf.write(out or path, sing_parts(vocals, music, sr, plan, steps, report, cancelled, words, lyrics, sex), sr, subtype="PCM_16")
    there = {p["part"] for p in found if p["sung"]}
    return [p["name"] for k, p in enumerate(sections.parts(lyrics)) if k not in there and p["name"]]


def revoice(path: str, voice: str, steps=25, report=lambda p, t: None, cancelled=lambda: False, words: str = "",
            new_song: bool = False, lyrics: str = "") -> None:
    """Turn the vocals of the song at `path` into the voice `voice` (the file is replaced). `new_song`: just made and free in its
    key, so the whole song may be moved to the height of an own voice (song_fit)"""
    import soundfile as sf
    problem = problem_with(voice)
    if problem:
        raise RuntimeError(problem)
    report(5, "Separating the vocals from the music")
    drums: list = []
    if new_song:
        vocals, music, sr = separate_cached(path, drums=drums)
    else:
        vocals, music, sr = separate_cached(path)         # kept: a second try with the same song does not separate again
    if not _has_vocals(vocals, music):
        raise RuntimeError("The song has no vocals to sing with another voice.")
    t0 = time.time()
    with tempfile.TemporaryDirectory() as tmp:
        src, out = os.path.join(tmp, "vocals.wav"), os.path.join(tmp, "new.wav")
        sf.write(src, vocals, sr)
        rap = rap_shift(voice, vocals, sr, words, lyrics)
        fit = song_fit(voice, vocals, sr) if new_song and rap is None else None
        report(30, "Changing the voice")
        change(voice, src, out, steps, lambda t, f=None: report(30 + int(62 * f) if f is not None else 30, t), cancelled,
               fit[1] if fit else rap, singing=bool(fit))
        new, vsr = sf.read(out, dtype="float32", always_2d=True)
        report(95, "Mixing the new voice with the music")
        if fit and fit[0]:                                # the drums have no key: unchanged they keep their punch
            from services.transpose import transpose
            hits = drums[0] if drums else np.zeros_like(music)
            music = transpose(music - hits, sr, fit[0]) + hits
        sf.write(path, mix(music, sr, new, vsr, vocals), sr, subtype="PCM_16")
    print(f"[revoice] {voice}: {time.time() - t0:.0f} s", flush=True)
