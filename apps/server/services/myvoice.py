"""My Voice: a voice profile made from the user's own recordings, for the voice exchange (Seed-VC).

Seed-VC needs only a short, clean recording of the target voice (about 10 to 25 seconds). The app asks the user to read
a few sentences (and, if they like, to sing a few notes), cuts the silence away, joins the clips into one reference file
(`prompt.wav`) and stores it with a `voice.json` next to the built-in voices of the Vocal Editor:

    <AMS_HOME>/my-voices/<id>/prompt.wav, voice.json

`soulx.voices()` lists them too (marked "own"), so they show up as a singer in Create and can be used by
`services/revoice.py` like a built-in voice. They cannot sing notes of the Vocal Editor (that needs the transcription
of the prompt that only the built-in voices have).
"""
from __future__ import annotations

import json
import os
import re
import shutil
import time
from pathlib import Path

import numpy as np

HOME = Path(os.environ.get("AMS_HOME", Path.home() / ".ai-music-studio"))
OWN = Path(os.environ.get("AMS_MY_VOICES", HOME / "my-voices"))
SR = 44100
MAX_SPEECH = 25.0          # seconds of speech in the reference (Seed-VC uses about 25 s of it)
MAX_SUNG = 6.0             # seconds of sung notes in the reference: with nothing but "la" in it a song sounded less like the voice
                           # than with some notes and speech (24.12.2026: similarity 0.72 against 0.79)
MAX_NOTE = 2.0             # seconds of one sung note in the reference, so that several notes fit
MAX_TRAIN = 150.0          # seconds of speech, and of singing, kept for the training (train.wav): all that was recorded
MAX_FILE = 900.0           # seconds that are read of an uploaded audio file
MIN_SPEECH = 8.0           # less than this is too little to copy a voice
SUNG_TOP = 1100            # Hz, the highest sung note that is looked for
SOFT_DB = 5.0              # a sung note is soft when its first harmonic is so much louder than the next three (measured: strong
                           # singing -11 to +2 dB, thin head voice +5 to +11)
SOFT_TOP = 450             # Hz, above this the first harmonic is the loudest one in a strong voice too: nothing can be said
GAP = 0.2                  # pause between the clips, in seconds


def own_voices() -> list[dict]:
    """the user's voices: same shape as soulx.voices(), marked own"""
    out = []
    if OWN.exists():
        for d in sorted(OWN.iterdir()):
            v, p = d / "voice.json", d / "prompt.wav"
            if v.exists():
                try:
                    info = json.load(open(v, encoding="utf-8"))
                except Exception:  # noqa: BLE001 - a broken file: skip the voice
                    continue
                if not p.exists() and not info.get("online"):
                    continue
                out.append({"id": d.name, **info, "own": True, "demo": str(p) if p.exists() else None, "styles": {},
                            "sample": str(d / "test.wav") if (d / "test.wav").exists() else None,
                            "trained": (d / "trained.npz").exists()})
    return out


def voice_dir(voice: str) -> Path | None:
    """the folder of one of the user's voices (None if there is no such voice)"""
    if not voice or not re.fullmatch(r"[A-Za-z0-9_-]+", voice):
        return None
    d = OWN / voice
    return d if (d / "prompt.wav").exists() or (voice.startswith("el-") and (d / "voice.json").exists()) else None


def _load(path: str) -> np.ndarray:
    """a recording as mono float32 at SR"""
    import soundfile as sf
    data, sr = sf.read(path, dtype="float32", always_2d=True)
    x = data.mean(1)
    if sr != SR:
        from services.library import resample       # soxr, or scipy where librosa is not installed
        x = resample(x, sr, SR)
    return np.asarray(x, dtype=np.float32)


def trim(x: np.ndarray, sr: int = SR) -> np.ndarray:
    """cut the silence at the start and the end (the level of the quiet parts decides what is silence)"""
    if len(x) < sr // 10:
        return x
    win = sr // 50
    n = len(x) // win
    e = np.sqrt((x[: n * win].reshape(n, win) ** 2).mean(1)) + 1e-9
    floor = np.percentile(e, 10)
    loud = np.where(e > max(floor * 4, e.max() * 0.04))[0]
    if len(loud) == 0:
        return x
    a = max(0, (loud[0] - 3) * win)
    b = min(len(x), (loud[-1] + 4) * win)
    return x[a:b]


def median_f0(x: np.ndarray, sr: int = SR, every: int = 1, top: float = 400) -> float:
    """typical pitch in Hz of the voiced parts (0.0 if none); `every`: look only at every n-th frame (faster for a long song);
    `top`: the highest pitch looked for (400 for speech, more for sung notes)"""
    frame, hop = int(sr * 0.04), int(sr * 0.02) * max(1, every)
    lo, hi = int(sr / top), int(sr / 70)
    pitches = []
    for i in range(0, len(x) - frame - hi, hop):
        f = x[i:i + frame]
        if np.sqrt(np.mean(f ** 2)) < 0.02:
            continue
        f = f - f.mean()
        ac = np.correlate(f, f, mode="full")[frame - 1:]
        if ac[0] <= 0:
            continue
        below = np.flatnonzero(ac[:hi] <= 0)         # the hill around lag 0 must be over: a soft low "uuuh" was taken for 1100 Hz
        start = max(lo, int(below[0])) if len(below) else hi
        if start >= hi:
            continue
        k = int(np.argmax(ac[start:hi])) + start
        if ac[k] / ac[0] > 0.45:
            pitches.append(sr / k)
    return float(np.median(pitches)) if pitches else 0.0


def softness(x: np.ndarray, f0: float, sr: int = SR) -> float:
    """How thin a sung "aaah" is: the first harmonic against the strongest of the next three, in dB. A strong voice, as in speaking
    or calling, has more overtones (below 0), a soft head voice nearly none. Only for an open "a": in "oooh" and "uuuh" the
    mouth itself makes the first harmonic loud."""
    n = int(0.08 * sr)
    if not f0 or len(x) < n:
        return 0.0
    level = float(np.sqrt(np.mean(x ** 2)))
    freq = np.fft.rfftfreq(8 * n, 1 / sr)
    bands = [np.flatnonzero((freq > (k - 0.3) * f0) & (freq < (k + 0.3) * f0)) for k in (1, 2, 3, 4)]
    out = []
    for i in range(0, len(x) - n + 1, n):
        w = x[i:i + n]
        if np.sqrt(np.mean(w ** 2)) < level * 0.25:
            continue
        s = np.abs(np.fft.rfft(w * np.hanning(n), 8 * n)) + 1e-9
        h = [float(s[b].max()) for b in bands]
        out.append(20 * np.log10(h[0] / max(h[1:])))
    return float(np.median(out)) if out else 0.0


def estimate_gender(x: np.ndarray, sr: int = SR) -> str:
    """'male' or 'female' from the typical pitch of the voiced parts (below about 165 Hz: male)"""
    f0 = median_f0(x, sr)
    return "" if not f0 else "male" if f0 < 165 else "female"


def quality(x: np.ndarray, sr: int = SR, sung: bool = False, open_a: bool = False) -> dict:
    """simple checks of one recording for the screen: level (peak, dBFS), clipping, the noise floor and the pitch in Hz.
    `sung`: a held note (it has no pauses, so nothing can be said about the noise of the room, but there must be a tone);
    `open_a`: the note is sung on "aaah", so it can be heard whether it was sung with a strong or a thin voice"""
    if len(x) == 0:
        return {"seconds": 0.0, "peak": -120.0, "clipped": False, "noise": -120.0, "ok": False, "hint": "empty", "f0": 0.0}
    peak = float(np.max(np.abs(x)))
    win = sr // 50
    n = max(1, len(x) // win)
    e = np.sqrt((x[: n * win].reshape(n, win) ** 2).mean(1)) + 1e-9
    noise = 20 * np.log10(float(np.percentile(e, 10)))
    peak_db = 20 * np.log10(peak + 1e-9)
    f0 = median_f0(x, sr, 2, SUNG_TOP if sung else 400)
    hint = ""
    if peak >= 0.99:
        hint = "clipped"            # too loud
    elif peak_db < -30:
        hint = "quiet"              # too quiet
    elif sung:
        hint = "" if f0 else "empty"    # no tone was heard
        if open_a and 0 < f0 <= SOFT_TOP and softness(x, f0, sr) > SOFT_DB:
            hint = "soft"           # a thin head voice: songs need the strong voice
    elif noise > -40:
        hint = "noisy"              # a loud room
    return {"seconds": round(len(x) / sr, 2), "peak": round(peak_db, 1), "clipped": peak >= 0.99, "noise": round(float(noise), 1), "ok": not hint, "hint": hint,
            "f0": round(f0, 1)}


def _join(clips: list[np.ndarray], limit: float) -> np.ndarray:
    """the clips one after the other (a short pause between them) until `limit` seconds are reached"""
    out, total = [], 0.0
    gap = np.zeros(int(GAP * SR), dtype=np.float32)
    for c in clips:
        if total >= limit:
            break
        room = int((limit - total) * SR)
        c = c[:room]
        out += [c, gap]
        total += len(c) / SR + GAP
    return np.concatenate(out) if out else np.zeros(0, dtype=np.float32)


def phrases(x: np.ndarray, sr: int = SR, pause: float = 0.5) -> list[np.ndarray]:
    """the parts of a long recording in which somebody is heard, without the pauses longer than `pause` seconds"""
    win = sr // 50
    n = len(x) // win
    if n < 5:
        return []
    e = np.sqrt((x[: n * win].reshape(n, win) ** 2).mean(1)) + 1e-9
    loud = np.where(e > max(min(float(np.percentile(e, 10)) * 4, e.max() * 0.2), e.max() * 0.04))[0]
    if not len(loud):
        return []
    cuts = np.where(np.diff(loud) > pause * 50)[0]
    starts, ends = np.r_[loud[0], loud[cuts + 1]], np.r_[loud[cuts], loud[-1]]
    return [x[max(0, a - 3) * win: min(n, b + 4) * win] for a, b in zip(starts, ends)]


def _load_any(path: str) -> np.ndarray:
    """like _load, for every audio format (m4a, aac and others over ffmpeg); only the first MAX_FILE seconds"""
    import soundfile as sf
    from services.audio_save import _decode_with_ffmpeg
    from services.library import resample
    tmp = None
    try:
        try:
            info = sf.info(path)
        except Exception:  # noqa: BLE001 - a format soundfile cannot read
            tmp = _decode_with_ffmpeg(path)
            if not tmp:
                raise ValueError("This audio file could not be read. Save it as WAV or MP3 and try again.") from None
            path, info = tmp, sf.info(tmp)
        data, sr = sf.read(path, dtype="float32", always_2d=True, frames=int(MAX_FILE * info.samplerate))
    finally:
        if tmp:
            os.unlink(tmp)
    x = data.mean(1)
    return np.asarray(x if sr == SR else resample(x, sr, SR), dtype=np.float32)


def upload(name: str, files: list[str], gender: str = "", permission: bool = False) -> dict:
    """A voice from audio files the user has, usable at once without a training. `permission`: the user confirmed that it is
    their own voice or that they may use it; without it no voice is made."""
    if not permission:
        raise ValueError("Please confirm that it is your own voice or that you have the permission to use it.")
    heard, noisy = [], False
    for f in files:
        x = _load_any(f)
        peak = float(np.max(np.abs(x))) if len(x) else 0.0
        if peak < 1e-3:
            continue
        x = x * (0.9 / peak)
        noisy = noisy or quality(x)["hint"] == "noisy"
        heard += phrases(x)
    if sum(len(c) for c in heard if len(c) > SR * 0.5) / SR < MIN_SPEECH:
        raise ValueError("There is too little voice in the file: at least 8 seconds are needed, 30 seconds are better.")
    made = build(name, heard, [], gender, {"description": "a voice from an audio file", "uploaded": True,
                 "credit": "From an audio file; the user confirmed the permission on " + time.strftime("%Y-%m-%d")})
    return {**made, "noisy": noisy}


def build(name: str, speech: list, sung: list[str] | None = None, gender: str = "", more: dict | None = None) -> dict:
    """Make the voice from the recordings (WAV files, or the sound itself). `more` goes into voice.json. Raises ValueError with a
    message for the user if there is too little."""
    import soundfile as sf
    name = re.sub(r"\s+", " ", name).strip()[:40]
    if not name:
        raise ValueError("Give the voice a name.")
    sp = [trim(_load(p)) if isinstance(p, str) else p for p in speech]
    sp = [c for c in sp if len(c) > SR * 0.5]
    total = sum(len(c) for c in sp) / SR
    if total < MIN_SPEECH:
        raise ValueError(f"The recordings are too short ({total:.0f} s): read at least {MIN_SPEECH:.0f} seconds, better 30.")
    sg = [trim(_load(p)) for p in (sung or [])]
    sg = [c for c in sg if len(c) > SR * 0.5]
    parts = [_join([c[: int(MAX_NOTE * SR)] for c in sg] if len(sg) > 1 else sg, MAX_SUNG)] if sg else []
    parts.append(_join(sp, MAX_SPEECH))
    ref = np.concatenate(parts)
    peak = float(np.max(np.abs(ref))) or 1.0
    ref = ref * (0.9 / peak)                          # the level of the reference is made the same for every voice
    # everything that was recorded, for the training: the singing first, then the speech
    all_sung, all_speech = _join(sg, MAX_TRAIN), _join(sp, MAX_TRAIN)
    material = np.concatenate([all_sung, all_speech])
    material = material * (0.9 / (float(np.max(np.abs(material))) or 1.0))
    vid = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "voice"
    vid = f"my-{vid}"
    d = OWN / vid
    n = 2
    while d.exists():
        d = OWN / f"my-{re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-') or 'voice'}-{n}"
        n += 1
    d.mkdir(parents=True)
    sf.write(str(d / "prompt.wav"), ref, SR, subtype="PCM_16")
    sf.write(str(d / "train.wav"), material, SR, subtype="PCM_16")
    notes = [round(69 + 12 * float(np.log2(f / 440)), 1) for f in (median_f0(c, SR, 2, SUNG_TOP) for c in sg) if f]
    g = gender if gender in ("male", "female") else estimate_gender(np.concatenate(sp))
    info = {"name": name, "singer": name, "gender": g, "kind": "own", "style": "own", "description": "your own voice",
            "credit": "Own voice, recorded by the user", "own": True, "created": time.strftime("%Y-%m-%d %H:%M"),
            "seconds": round(len(ref) / SR, 1), "sung": bool(sg),
            "sung_seconds": round(len(parts[0]) / SR, 1) if sg else 0.0, "f0": round(median_f0(np.concatenate(sp)), 1),
            "recorded": round(len(material) / SR, 1), "train_sung": round(len(all_sung) / SR, 2), "sung_notes": notes, **(more or {})}
    json.dump(info, open(d / "voice.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    return {"id": d.name, **info}


def add_singing(voice: str, sung: list[str]) -> dict:
    """More sung notes for a voice that exists: what was recorded before stays, the voice only has to be trained again.
    The new notes come first in train.wav, so that they are all in it when there is more than MAX_TRAIN of singing."""
    import soundfile as sf
    d = voice_dir(voice)
    if d is None or not (d / "prompt.wav").exists():
        raise ValueError("No such voice.")
    new = [c for c in (trim(_load(p)) for p in sung) if len(c) > SR * 0.5]
    hz = [median_f0(c, SR, 2, SUNG_TOP) for c in new]
    new = [c for c, f in zip(new, hz) if f]              # silence and noise teach nothing
    if not new:
        raise ValueError("No sung note was heard: sing at least one note.")
    info = json.load(open(d / "voice.json", encoding="utf-8"))
    kept, at = d / "train.wav", float(info.get("train_sung") or 0)
    if not kept.is_file():                               # a voice from before 1.0.178 has only its reference
        kept, at = d / "prompt.wav", float(info.get("sung_seconds") or 0)
    old = _load(str(kept))
    cut = min(len(old), int(at * SR))
    fresh = _join(new, MAX_TRAIN)
    fresh = fresh * (0.9 / (float(np.max(np.abs(fresh))) or 1.0))        # as loud as what is there
    singing = np.concatenate([fresh, old[:cut]])[: int(MAX_TRAIN * SR)]
    material = np.concatenate([singing, old[cut:]])
    tmp = d / "train.new.wav"
    sf.write(str(tmp), material, SR, subtype="PCM_16")
    notes = [round(69 + 12 * float(np.log2(f / 440)), 1) for f in hz if f]
    info.update(sung=True, recorded=round(len(material) / SR, 1), train_sung=round(len(singing) / SR, 2),
                sung_notes=notes + list(info.get("sung_notes") or []))
    side = d / "voice.json.tmp"
    with open(side, "w", encoding="utf-8") as f:
        json.dump(info, f, ensure_ascii=False, indent=1)
    os.replace(tmp, d / "train.wav")
    os.replace(side, d / "voice.json")
    return {"id": d.name, **info}


def export_voice(voice: str, path: str) -> str:
    """the voice as one file (a zip with prompt.wav and voice.json) to copy to another PC"""
    import zipfile
    d = voice_dir(voice)
    if d is None:
        raise ValueError("No such voice.")
    if not (d / "prompt.wav").exists():
        raise ValueError("An online voice has no recording to export: connect it on the other PC too.")
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.write(d / "prompt.wav", "prompt.wav")
        z.write(d / "voice.json", "voice.json")
        for more in ("trained.npz", "train.wav"):        # the training, and what it was made of (to train again there)
            if (d / more).exists():
                z.write(d / more, more)
    return path


def import_voice(path: str) -> dict:
    """a voice file made by export_voice(): it becomes a new voice (the name gets a number if it is taken)"""
    import io
    import zipfile
    import soundfile as sf
    try:
        z = zipfile.ZipFile(path)
        info = json.loads(z.read("voice.json").decode("utf-8"))
        raw = z.read("prompt.wav")
        sf.info(io.BytesIO(raw))
        material = z.read("train.wav") if "train.wav" in z.namelist() and z.getinfo("train.wav").file_size < 60 * 1024 * 1024 else b""
        if material:
            sf.info(io.BytesIO(material))
        learnt = z.read("trained.npz") if "trained.npz" in z.namelist() and z.getinfo("trained.npz").file_size < 100 * 1024 * 1024 else b""
    except Exception:  # noqa: BLE001
        raise ValueError("This is not a voice file of AI Music Studio.")
    if len(raw) > 60 * 1024 * 1024 or not isinstance(info, dict):
        raise ValueError("This is not a voice file of AI Music Studio.")
    name = re.sub(r"\s+", " ", str(info.get("name", "")).strip())[:40] or "Voice"
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "voice"
    d, n = OWN / f"my-{base}", 2
    while d.exists():
        d = OWN / f"my-{base}-{n}"
        n += 1
    d.mkdir(parents=True)
    (d / "prompt.wav").write_bytes(raw)
    if material:
        (d / "train.wav").write_bytes(material)
    if learnt:                                           # trained on the other PC: no need to do it again
        from services import voicetrain
        (d / "trained.npz").write_bytes(learnt)
        if not voicetrain.valid(str(d / "trained.npz")):
            (d / "trained.npz").unlink()
    keep = {k: info[k] for k in ("gender", "seconds", "sung", "sung_seconds", "f0", "shift", "created", "recorded", "train_sung", "sung_notes", "fit") if k in info}
    out = {"name": name, "singer": name, "kind": "own", "style": "own", "description": "your own voice", "credit": "Own voice, recorded by the user",
           "own": True, **keep}
    json.dump(out, open(d / "voice.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    return {"id": d.name, **out}


def add_online(voice_id: str, name: str, gender: str = "", library_id: str = "") -> dict:
    """a voice of the user's ElevenLabs account as one of the own voices: no recording here, only its number. `library_id`: its
    number in the public library, when it came from there"""
    if not re.fullmatch(r"[A-Za-z0-9]+", voice_id or ""):
        raise ValueError("No such voice.")
    name = re.sub(r"\s+", " ", name).strip()[:40] or "ElevenLabs"
    d = OWN / f"el-{voice_id}"
    d.mkdir(parents=True, exist_ok=True)
    info = {"name": name, "singer": name, "gender": gender if gender in ("male", "female") else "", "kind": "own", "style": "own",
            "description": "online voice (ElevenLabs)", "credit": "Voice of the user's ElevenLabs account", "own": True,
            "online": "elevenlabs", "online_id": voice_id, **({"library_id": library_id} if library_id else {}), "created": time.strftime("%Y-%m-%d %H:%M")}
    json.dump(info, open(d / "voice.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    return {"id": d.name, **info}


def rename(voice: str, name: str) -> dict:
    """give one of the user's voices a new name (what is shown in the gallery and in Create → Singer)"""
    d = voice_dir(voice)
    name = re.sub(r"\s+", " ", name).strip()[:40]
    if d is None:
        raise ValueError("No such voice.")
    if not name:
        raise ValueError("Give the voice a name.")
    info = json.load(open(d / "voice.json", encoding="utf-8"))
    info["name"] = info["singer"] = name
    json.dump(info, open(d / "voice.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    return {"id": d.name, **info}


def set_gender(voice: str, gender: str) -> dict:
    """the voice type (male / female): the sample and the song are made with a model singer of the same type, so a wrong
    type gives a squeaky or growling voice. The stored sample is dropped (it was made with the other type)."""
    d = voice_dir(voice)
    if d is None:
        raise ValueError("No such voice.")
    if gender not in ("male", "female"):
        raise ValueError("The voice type is male or female.")
    info = json.load(open(d / "voice.json", encoding="utf-8"))
    info["gender"] = gender
    json.dump(info, open(d / "voice.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    try:
        (d / "test.wav").unlink()
    except OSError:
        pass
    return {"id": d.name, **info}


def set_pitch(voice: str, shift: int) -> dict:
    """the octave of the voice (-12, 0, 12 semitones): for a voice that sounds far too high (lower) or too deep (higher).
    The stored sample is dropped (it was made with the old shift)."""
    d = voice_dir(voice)
    if d is None:
        raise ValueError("No such voice.")
    info = json.load(open(d / "voice.json", encoding="utf-8"))
    info["shift"] = max(-12, min(12, 12 * round(int(shift) / 12)))       # whole octaves: anything else is out of key with the music
    json.dump(info, open(d / "voice.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    try:
        (d / "test.wav").unlink()
    except OSError:
        pass
    return {"id": d.name, **info}


def set_fit(voice: str, fit: dict | None) -> None:
    """what services/voicefit.py measured for this voice; None: forget it (the voice was trained again)"""
    d = voice_dir(voice)
    if d is None:
        raise ValueError("No such voice.")
    info = json.load(open(d / "voice.json", encoding="utf-8"))
    info.pop("fit", None)
    if fit:
        info["fit"] = fit
    tmp = d / "voice.json.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(info, f, ensure_ascii=False, indent=1)
    os.replace(tmp, d / "voice.json")
    (d / "test.wav").unlink(missing_ok=True)             # the sample was made with the other setting


def delete(voice: str) -> bool:
    d = voice_dir(voice)
    if d is None or d.resolve().parent != OWN.resolve():
        return False
    shutil.rmtree(d, ignore_errors=True)
    return True
