"""What kind of song is this? Genre, mood, tempo, key and voice, for the suggestions of the Remix page.

Genre and mood: CLAP (LAION, Apache-2.0; the music and speech model) puts sound and words into the same space. Only the half that hears is
downloaded (78 MB, once); the words are worked out already (data/song_words.npz). It says "sounds like", it does not know the song.
Whether a man or a woman sings it does not hear reliably, so that is measured on the separated vocals.
"""
from __future__ import annotations

import os
from functools import lru_cache

import numpy as np

FILE = "clap_music_audio_q8.onnx"
URL = "https://huggingface.co/Xenova/larger_clap_music_and_speech/resolve/e9fd5ac1dbf3280936a7fc3ec8a020453ff184db/onnx/audio_model_quantized.onnx"
SHA256 = "021dd4fb962b4ed20cc3a6730b09e0ccf9f9c49931047032118a3b64828513a6"
SR, PART = 48000, 480000                                                  # it hears ten seconds at a time


def ensure(stage=lambda text: None) -> str | None:
    from services import beats
    return beats.fetch(URL, SHA256, os.path.join(os.path.dirname(beats.model_path()), FILE), "the genre finder", stage)


@lru_cache(maxsize=1)
def words() -> dict[str, np.ndarray]:
    with np.load(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "song_words.npz")) as f:
        return {k: f[k].astype(np.float32) if f[k].dtype.kind == "f" else f[k] for k in f.files}


def hear(mono: np.ndarray, path: str) -> np.ndarray:
    """What the model hears in six places of the song (48 kHz): one direction of length 1"""
    import librosa
    import onnxruntime as ort
    o = ort.SessionOptions()
    o.log_severity_level = 3
    model = ort.InferenceSession(path, sess_options=o, providers=["CPUExecutionProvider"])
    heard = []
    for a in np.linspace(0.1, 0.9, min(6, max(1, len(mono) // PART))) * max(0, len(mono) - PART):
        x = mono[int(a):int(a) + PART]
        x = np.pad(x, (0, PART - len(x)))
        mel = librosa.feature.melspectrogram(y=x, sr=SR, n_fft=1024, hop_length=480, n_mels=64, fmin=50, fmax=14000, power=2)
        db = librosa.power_to_db(mel, ref=1.0, amin=1e-10, top_db=None).T[None, None].astype(np.float32)
        v = model.run(None, {model.get_inputs()[0].name: db})[0][0]
        heard.append(v / np.linalg.norm(v))
    v = np.mean(heard, 0)
    return v / np.linalg.norm(v)


def describe(heard: np.ndarray) -> dict:
    """{"genres": the three nearest, "styles": every remix style, the nearest first, "mood"}"""
    from services.club_remix import STYLES
    w = words()
    near = w["genre"] @ heard
    order = [str(w["genres"][i]) for i in np.argsort(-near)]
    return {"genres": order[:3], "styles": [g for g in order if g in STYLES], "mood": str(w["moods"][int(np.argmax(w["mood"] @ heard))])}


def outline(mono: np.ndarray, columns: int = 2400) -> list[float]:
    """The wave form for the page: how loud every column is, 0 to 1. Fine enough to see the single beats. Not the peaks: in a song that is
    mastered loud they are at the top nearly everywhere, and the picture is one solid block."""
    step = max(1, int(np.ceil(len(mono) / columns)))
    x = np.sqrt((mono[: len(mono) // step * step].reshape(-1, step) ** 2).mean(1))
    return [round(float(v), 2) for v in np.minimum(1, x / (float(np.percentile(x, 99)) or 1))]


def analyze_song(path: str) -> dict:
    """The quick part (seconds): length, wave form, tempo, key, genre, mood. What cannot be found out is left out."""
    import librosa
    from services import beats, club_remix, samples
    y, sr = librosa.load(path, sr=44100, mono=False)
    y = np.atleast_2d(y)
    if y.shape[1] < sr * 5:
        raise ValueError("The song is too short: at least 5 seconds are needed.")
    mono = y.mean(0)
    out: dict = {"seconds": round(len(mono) / sr, 1), "wave": outline(mono)}
    beats.ensure()
    tempo = beats.track(mono, sr) or samples.analyze(path)
    if tempo.get("bpm"):
        out["bpm"] = round(float(tempo["bpm"]), 1)
    key = club_remix.key_name(y.T, sr)
    if key:
        out["key"] = key
    model = ensure()
    if model:
        out.update(describe(hear(librosa.resample(mono, orig_sr=sr, target_sr=SR), model)))
    return out


def voice_kind(vocals: np.ndarray, music: np.ndarray, sr: int) -> str:
    """"none", "low" (most likely a man), "high" (most likely a woman) or "voice" when the pitch does not tell"""
    import librosa
    from services.revoice import _has_vocals
    if not _has_vocals(vocals, music):
        return "none"
    x = librosa.resample(vocals.mean(1).astype(np.float32), orig_sr=sr, target_sr=16000)
    size = 16000 * 8
    level = [float(np.sqrt(np.mean(x[a:a + size] ** 2))) for a in range(0, max(1, len(x) - size), size)] or [0.0]
    found = []
    for k in np.argsort(level)[::-1][:4]:                                  # the four strongest places
        f0, _, sure = librosa.pyin(x[k * size:(k + 1) * size], fmin=65, fmax=800, sr=16000, frame_length=1024, hop_length=320)
        found.append(f0[(sure > 0.5) & np.isfinite(f0)])
    f0 = np.concatenate(found)
    if len(f0) < 50:
        return "voice"
    middle = float(np.median(f0))
    return "low" if middle < 160 else "high" if middle > 235 else "voice"
