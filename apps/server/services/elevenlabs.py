"""ElevenLabs as an ONLINE way to change the voice of a song (optional, with the user's own account and key).

The vocals of the song are sent to ElevenLabs (Voice Changer, mode "singing": the key of the song is kept) and come back in a
voice of the user's own account; the music stays on this PC. Nothing is sent before the user has entered a key and connected a
voice. The key is stored in `<AMS_HOME>/elevenlabs.json`, never sent back to the screen, and never written to a song or a log.

API as in the official SDK (github.com/elevenlabs/elevenlabs-python): GET v2/voices, GET v1/user/subscription,
POST v1/voice-changer/{voice_id} (multipart: audio, model_id, voice_changer_mode, pitch_shift_semitones).
"""
import io
import json
import os
import re
import tempfile
import time
from pathlib import Path

import numpy as np

BASE = "https://api.elevenlabs.io"
MODEL = "eleven_voice_changer_v2"
OUTPUT = "mp3_44100_128"        # 192 kbit/s needs their Creator plan, WAV at 44.1 kHz their Pro plan
MAX_PIECE = 240.0               # seconds per request (their limit is 5 minutes)
NO_KEY = "Connect your ElevenLabs account first: My Voices → Online voice (ElevenLabs)."


def _file() -> Path:
    return Path(os.environ.get("AMS_HOME", Path.home() / ".ai-music-studio")) / "elevenlabs.json"


def key() -> str:
    try:
        return str(json.load(open(_file(), encoding="utf-8")).get("key", ""))
    except Exception:  # noqa: BLE001 - not connected
        return ""


def set_key(k: str) -> None:
    """store the key (readable only by the user where the system knows such rights); "" removes it"""
    p = _file()
    k = k.strip()
    if not k:
        p.unlink(missing_ok=True)
        return
    p.parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(p, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump({"key": k}, f)


def error_text(status: int, body: str) -> str:
    """a message for the user from an error of the API"""
    try:
        detail = json.loads(body).get("detail")
    except Exception:  # noqa: BLE001
        detail = None
    code = str(detail.get("status") or detail.get("code") or "") if isinstance(detail, dict) else ""
    text = str(detail.get("message") or "") if isinstance(detail, dict) else str(detail or "")
    if "copyright" in code:
        return "ElevenLabs refused the vocals: it takes them for a protected song."
    if "quota" in code or status == 402:
        return "Your ElevenLabs credits are used up, or your plan does not include this."
    if "permission" in code:
        return "The ElevenLabs key lacks a permission: allow Voices (read) and Voice Changer (speech to speech) for the key."
    if status == 401:
        return "ElevenLabs does not accept the key. Check it on elevenlabs.io."
    if status == 429:
        return "ElevenLabs is busy or your plan allows no more requests at the same time. Try again in a moment."
    return f"ElevenLabs answered with an error ({status}): {text[:200]}" if text else f"ElevenLabs answered with an error ({status})."


def _request(method: str, path: str, k: str | None = None, timeout: float = 30.0, **kw):
    import httpx
    k = k if k is not None else key()
    if not k:
        raise RuntimeError(NO_KEY)
    try:
        r = httpx.request(method, BASE + path, headers={"xi-api-key": k}, timeout=httpx.Timeout(timeout, connect=15.0), **kw)
    except httpx.TimeoutException:
        raise RuntimeError("ElevenLabs did not answer in time. Try again.") from None
    except httpx.HTTPError:
        raise RuntimeError("ElevenLabs cannot be reached. Is this PC online?") from None
    if r.status_code >= 300:
        raise RuntimeError(error_text(r.status_code, r.text))
    return r


def account_voices(k: str | None = None) -> list[dict]:
    """the voices of the user's account, the own (cloned) ones first"""
    out, token = [], None
    for _ in range(10):                                   # 100 per page
        q = {"page_size": 100, **({"next_page_token": token} if token else {})}
        j = _request("GET", "/v2/voices", k, params=q).json()
        for v in j.get("voices", []):
            g = str((v.get("labels") or {}).get("gender", "")).lower()
            out.append({"voice_id": v["voice_id"], "name": v.get("name") or v["voice_id"], "category": v.get("category") or "",
                        "gender": g if g in ("male", "female") else ""})
        token = j.get("next_page_token")
        if not j.get("has_more") or not token:
            break
    return sorted(out, key=lambda v: (v["category"] not in ("cloned", "professional"), v["name"].lower()))


def sample(voice_id: str) -> str:
    """the example ElevenLabs has for a voice of the account, as a file on this PC. It costs no credits: nothing is generated."""
    if not re.fullmatch(r"[A-Za-z0-9]+", voice_id or ""):
        raise RuntimeError("This online voice is damaged: remove it and connect it again.")
    f = _file().with_name("elevenlabs-samples") / f"{voice_id}.mp3"
    if f.is_file():
        return str(f)
    url = str(_request("GET", f"/v1/voices/{voice_id}").json().get("preview_url") or "")
    if not url.startswith("https://"):
        raise RuntimeError("ElevenLabs has no example of this voice. Play it once on elevenlabs.io, or add it and press Test sung.")
    import httpx
    try:
        r = httpx.request("GET", url, timeout=httpx.Timeout(30.0, connect=15.0), follow_redirects=True)      # a public file: without the key
    except httpx.HTTPError:
        raise RuntimeError("ElevenLabs cannot be reached. Is this PC online?") from None
    if r.status_code != 200 or not r.content:
        raise RuntimeError(f"The example of this voice could not be loaded ({r.status_code}).")
    f.parent.mkdir(parents=True, exist_ok=True)
    part = f.with_suffix(".part")
    part.write_bytes(r.content)
    os.replace(part, f)
    return str(f)


def credits() -> dict | None:
    """{"used", "limit"} of the account, None if the key may not read it (it is only a hint on the screen)"""
    try:
        j = _request("GET", "/v1/user/subscription").json()
        return {"used": int(j["character_count"]), "limit": int(j["character_limit"])}
    except Exception:  # noqa: BLE001
        return None


# ── the conversion ──────────────────────────────────────────────────────────────────────────────────────────────

def cut_points(x: np.ndarray, sr: int, most: float = MAX_PIECE) -> list[tuple[int, int]]:
    """pieces of at most `most` seconds, cut at the quietest place of the last 30 seconds of a piece (not inside a word)"""
    out, a, n = [], 0, len(x)
    win = max(1, int(0.2 * sr))
    while n - a > most * sr:
        end = a + int(most * sr)
        lo = max(a + win, end - int(30 * sr))
        level = [(float(np.mean(x[i:i + win] ** 2)), i + win // 2) for i in range(lo, end - win, win // 2)]
        cut = min(level)[1] if level else end
        out.append((a, cut))
        a = cut
    out.append((a, n))
    return out


def align(new: np.ndarray, old: np.ndarray, sr: int, most: float = 0.25) -> np.ndarray:
    """`new` moved to where `old` is and cut to its length: an MP3 starts a little late, and the singing must stay on the beat.
    Compares the loudness curves (10 ms steps would be heard, so 2 ms)."""
    hop = max(1, int(sr * 0.002))

    def curve(x: np.ndarray) -> np.ndarray:
        m = len(x) // hop
        e = np.sqrt(np.mean(x[:m * hop].reshape(m, hop) ** 2, axis=1)) if m else np.zeros(1)
        e = np.convolve(e, np.ones(10) / 10, mode="same")
        return np.diff(e)

    a, b = curve(old), curve(new)
    k = int(most * sr / hop)
    n = min(len(a), len(b))
    shift = 0
    if n > 4 * k:
        a, b = a[:n], b[:n]
        score = [float(np.dot(a[k:n - k], b[k + d:n - k + d])) for d in range(-k, k + 1)]
        best = int(np.argmax(score))
        if score[best] > 0 and score[best] > 1.02 * score[k]:
            shift = (best - k) * hop
    y = new[shift:] if shift >= 0 else np.concatenate([np.zeros(-shift, new.dtype), new])
    return y[:len(old)] if len(y) >= len(old) else np.concatenate([y, np.zeros(len(old) - len(y), y.dtype)])


def convert(source: str, voice_id: str, out: str, report=lambda t, f=None: None, cancelled=lambda: False, shift: int = 0) -> str:
    """the vocals in `source` (WAV) sung by the voice `voice_id` of the account -> `out` (mono WAV, same length and timing)"""
    import soundfile as sf
    if not re.fullmatch(r"[A-Za-z0-9]+", voice_id or ""):
        raise RuntimeError("This online voice is damaged: remove it and connect it again.")
    data, sr = sf.read(source, dtype="float32", always_2d=True)
    x = data.mean(1)
    pieces = cut_points(x, sr)
    done, t0 = [], time.time()
    for i, (a, b) in enumerate(pieces):
        if cancelled():
            raise RuntimeError("Cancelled")
        p = x[a:b]
        report(f"ElevenLabs changes the voice (part {i + 1} of {len(pieces)})", i / len(pieces))
        if not len(p) or float(np.max(np.abs(p))) < 1e-3:              # silence costs nothing
            done.append(np.zeros(len(p), np.float32))
            continue
        buf = io.BytesIO()
        sf.write(buf, p, sr, format="FLAC", subtype="PCM_16")
        form = {"model_id": MODEL, "voice_changer_mode": "singing"}
        if shift:
            form["pitch_shift_semitones"] = str(shift)
        r = _request("POST", f"/v1/voice-changer/{voice_id}", timeout=600.0, params={"output_format": OUTPUT}, data=form,
                     files={"audio": ("vocals.flac", buf.getvalue(), "audio/flac")})
        y, ysr = _read(r.content)
        if ysr != sr:
            from services.library import resample
            y = resample(y, ysr, sr)
        done.append(align(y, p, sr))
    if cancelled():
        raise RuntimeError("Cancelled")
    sf.write(out, np.concatenate(done), sr)
    print(f"[elevenlabs] {len(x) / sr:.0f} s of vocals in {time.time() - t0:.0f} s, {len(pieces)} part(s)", flush=True)
    return out


def _read(raw: bytes) -> tuple[np.ndarray, int]:
    import soundfile as sf
    try:
        y, sr = sf.read(io.BytesIO(raw), dtype="float32", always_2d=True)
    except Exception:  # noqa: BLE001 - some builds of libsndfile read MP3 only from a file
        fd, p = tempfile.mkstemp(suffix=".mp3")
        try:
            with os.fdopen(fd, "wb") as f:
                f.write(raw)
            y, sr = sf.read(p, dtype="float32", always_2d=True)
        except Exception:  # noqa: BLE001
            raise RuntimeError("The answer of ElevenLabs is not a sound file.") from None
        finally:
            os.unlink(p)
    return y.mean(1), sr
