"""ElevenLabs as an ONLINE way to change the voice of a song (optional, with the user's own account and key).

The vocals of the song are sent to ElevenLabs (Voice Changer, mode "singing": the key of the song is kept) and come back in a
voice of the user's own account; the music stays on this PC. Nothing is sent before the user has entered a key and connected a
voice. The key is stored in `<AMS_HOME>/elevenlabs.json`, never sent back to the screen, and never written to a song or a log.

API as in the official SDK (github.com/elevenlabs/elevenlabs-python): GET v2/voices, GET v1/user/subscription,
POST v1/voice-changer/{voice_id} (multipart: audio, model_id, voice_changer_mode, pitch_shift_semitones),
GET v1/shared-voices and POST v1/voices/add/{owner}/{voice_id} (the voice library), POST v1/voices/add (a clone from recordings:
the only place where recordings of My Voice leave this PC, and only after the user agreed), POST v1/text-to-voice/design and
POST v1/text-to-voice (a voice made from a description).
"""
import base64
import io
import json
import os
import re
import sys
import tempfile
import time
from pathlib import Path

import numpy as np

BASE = "https://api.elevenlabs.io"
MODEL = "eleven_voice_changer_v2"
DESIGN_MODEL = "eleven_ttv_v3"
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
        return "The ElevenLabs key lacks a permission: allow Voices (read and write), Voice Changer (speech to speech) and Voice Generation for the key."
    if "limit" in code and "voice" in code:
        return "Your ElevenLabs account has no free place for another voice: delete one on elevenlabs.io."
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


def collections() -> list[dict]:
    """the user's own collections of voices: [{"id", "title"}]. An account or key without them: none"""
    try:
        got = _request("GET", "/v1/voices/collections").json().get("collections", [])
        return [{"id": str(c["collection_id"]), "title": str(c.get("title") or "?")} for c in got]
    except (RuntimeError, KeyError, ValueError, AttributeError) as e:
        print(f"[elevenlabs] collections: {e}", file=sys.stderr, flush=True)
        return []


def account_voices(k: str | None = None, collection: str = "") -> list[dict]:
    """the voices of the user's account (or of one of its collections), the own (cloned) ones first"""
    out, token = [], None
    for _ in range(10):                                   # 100 per page
        q = {"page_size": 100, **({"collection_id": collection} if collection else {}), **({"next_page_token": token} if token else {})}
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
    url = _library.get(voice_id, {}).get("preview") or str(_request("GET", f"/v1/voices/{voice_id}").json().get("preview_url") or "")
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


# ── the voice library, clones and described voices ──────────────────────────────────────────────────────────────

# The library has no filter for singers, and its search is fuzzy ("rapper" also finds "Yapping"): several words are searched, and
# only voices are kept whose name or description says so.
KINDS = {"singer": (("singer", "singing", "vocalist"), r"\b(singers?|singing|sings?|sung|vocalists?|acapella|a cappella|s[aä]nger(in)?|gesang|cantante|chanteu(r|se))\b"),
         "rapper": (("rapper", "rap", "hip hop"), r"\b(rap|raps|rappers?|rapping|hip[- ]?hop|mc)\b")}
PAGE = 30
_library: dict[str, dict] = {}          # voices seen in the library: their owner and example are not taken from the screen


def _shared(q: dict) -> dict:
    return _request("GET", "/v1/shared-voices", params={k: v for k, v in q.items() if v not in (None, "")}).json()


def library(search: str = "", gender: str = "", age: str = "", language: str = "", kind: str = "", page: int = 0) -> dict:
    """{"voices", "more"}: one page of the public voice library. Voices with a price of their own are left out."""
    q = {"gender": gender, "age": age, "language": language, "include_custom_rates": "false"}
    search = search.strip()[:100]
    if kind in KINDS:
        words, says = KINDS[kind]
        found: dict[str, dict] = {}
        for w in words:
            for v in _shared({**q, "search": w, "page_size": 100}).get("voices", []):
                text = f"{v.get('name', '')} {v.get('description') or ''} {v.get('descriptive') or ''}"
                if re.search(says, text, re.I) and all(p in text.lower() for p in search.lower().split()):
                    found.setdefault(v["voice_id"], v)
        raw, more = list(found.values()), False
    else:
        j = _shared({**q, "search": search, "page_size": PAGE, "page": max(0, page), **({} if search else {"sort": "trending"})})
        raw, more = j.get("voices", []), bool(j.get("has_more"))
    out = []
    for v in raw:
        if (v.get("rate") or 1) > 1 or v.get("add_blocked_reason"):
            continue
        _library[v["voice_id"]] = {"owner": v["public_owner_id"], "preview": v.get("preview_url") or "", "name": v.get("name") or "", "gender": str(v.get("gender") or "").lower()}
        out.append({"voice_id": v["voice_id"], "name": v.get("name") or v["voice_id"], "gender": v.get("gender") or "", "age": v.get("age") or "",
                    "language": v.get("language") or "", "accent": v.get("accent") or "", "style": v.get("descriptive") or "",
                    "description": v.get("description") or "", "category": "library"})
    return {"voices": out, "more": more}


def library_add(voice_id: str) -> dict:
    """put a voice of the library into the user's account: {"voice_id", "name", "gender"}"""
    v = _library.get(voice_id)
    if not v:
        raise RuntimeError("Search for the voice again.")
    j = _request("POST", f"/v1/voices/add/{v['owner']}/{voice_id}", json={"new_name": v["name"][:60] or "Voice"}).json()
    return {"voice_id": str(j.get("voice_id") or voice_id), "name": v["name"], "gender": v["gender"]}


CLONE_LEAST = 20.0                      # seconds; they recommend one minute or more


def clone(folder: Path, name: str, gender: str = "") -> dict:
    """a copy of a voice of My Voice in the user's account, made from its recordings: they are SENT to ElevenLabs"""
    import soundfile as sf
    source = next((p for p in (folder / "train.wav", folder / "prompt.wav") if p.is_file()), None)
    if source is None:
        raise RuntimeError("This voice has no recording on this PC.")
    x, sr = sf.read(str(source), dtype="float32", always_2d=True)
    x = x.mean(1)
    if len(x) < CLONE_LEAST * sr:
        raise RuntimeError("The recording is too short for a clone: record this voice again, one minute or more.")
    files = []
    for i, a in enumerate(range(0, len(x), int(60 * sr))):                 # small files: one of a minute has about 3 MB
        part = x[a:a + int(60 * sr)]
        if len(part) < 2 * sr:
            continue
        buf = io.BytesIO()
        sf.write(buf, part, sr, format="FLAC", subtype="PCM_16")
        files.append(("files", (f"voice-{i + 1}.flac", buf.getvalue(), "audio/flac")))
    data = {"name": name[:60], "remove_background_noise": "false"}
    if gender in ("male", "female"):
        data["labels"] = json.dumps({"gender": gender})
    j = _request("POST", "/v1/voices/add", timeout=300.0, data=data, files=files).json()
    return {"voice_id": str(j["voice_id"]), "verify": bool(j.get("requires_verification"))}


def _samples() -> Path:
    return _file().with_name("elevenlabs-samples")


def design(description: str) -> list[dict]:
    """voices made from a description (costs credits): [{"id", "file", "seconds"}]"""
    d = re.sub(r"\s+", " ", description).strip()
    if not 20 <= len(d) <= 1000:
        raise RuntimeError("Describe the voice with 20 to 1000 characters.")
    j = _request("POST", "/v1/text-to-voice/design", timeout=180.0, params={"output_format": OUTPUT},
                 json={"voice_description": d, "model_id": DESIGN_MODEL, "auto_generate_text": True}).json()
    out = []
    for p in j.get("previews", []):
        i = str(p.get("generated_voice_id") or "")
        if not re.fullmatch(r"[A-Za-z0-9]+", i):
            continue
        f = _samples() / f"design-{i}.mp3"
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(base64.b64decode(p.get("audio_base_64") or ""))
        out.append({"id": i, "file": str(f), "seconds": round(float(p.get("duration_secs") or 0), 1)})
    if not out:
        raise RuntimeError("ElevenLabs made no voice from this description. Describe it differently.")
    return out


def design_add(generated: str, name: str, description: str, gender: str = "") -> str:
    """keep one of the voices of design() in the user's account -> its voice_id"""
    if not re.fullmatch(r"[A-Za-z0-9]+", generated or ""):
        raise RuntimeError("Make the voices again.")
    j = _request("POST", "/v1/text-to-voice", timeout=60.0, json={
        "voice_name": name[:60], "voice_description": re.sub(r"\s+", " ", description).strip()[:1000], "generated_voice_id": generated,
        **({"labels": {"gender": gender}} if gender in ("male", "female") else {})}).json()
    return str(j["voice_id"])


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
