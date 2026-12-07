"""ACE-Step 1.5 through acestep.cpp (GGML): fast on AMD / Intel graphics cards (Vulkan), NVIDIA (CUDA) and the CPU.

acestep.cpp (MIT, https://github.com/ServeurpersoCom/acestep.cpp) is a C++ port of ACE-Step 1.5 without PyTorch. Its
`ace-server` is started here for the length of one job and talked to over HTTP on 127.0.0.1:

    POST /lm      caption (+ lyrics) -> the same request with lyrics, metadata and audio codes filled in
    POST /synth   that request -> audio (multipart/mixed: an audio part and a latent part)
    GET  /job?id= status, GET /job?id=&result=1 the result, POST /job?id=&cancel=1 stop

Both calls are asynchronous (they return a job id that is polled). The models are GGUF files in one folder.
The desktop app installs the program (AMS_ACECPP_DIR) and the models (AMS_ACECPP_MODELS); this module only uses them.
"""
from __future__ import annotations

import json
import os
import re
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from email import policy
from email.parser import BytesParser

# engine id -> (DiT file stem, label)
VARIANTS = {
    "ace-step-cpp": ("acestep-v15-turbo", "ACE-Step 1.5 Turbo"),
    "ace-step-cpp-xl": ("acestep-v15-xl-turbo", "ACE-Step 1.5 XL Turbo"),
}
CPP_ENGINES = tuple(VARIANTS)

QUANT_ORDER = ["Q4_K_M", "Q5_K_M", "Q6_K", "Q8_0", "BF16"]   # smaller first: what the app installs is what is used
LM_ORDER = ["0.6B", "1.7B", "4B"]     # the small one first: the 1.7B wrote nonsense on an older Radeon, the 0.6B is what ACE-Step Studio uses


ALLOWED_SWITCHES = {"--no-fa": 0, "--clamp-fp16": 0, "--no-batch-cfg": 0, "--keep-loaded": 0, "--device": 1}


def parse_extra_args(text: str) -> list[str]:
    """Extra switches for ace-server from Settings → AI Engines. Only a short list is passed on (a typo or something
    unknown would make the program refuse to start): --no-fa, --clamp-fp16, --no-batch-cfg, --keep-loaded, --device NAME."""
    parts = (text or "").split()
    out: list[str] = []
    i = 0
    while i < len(parts):
        flag = parts[i]
        n = ALLOWED_SWITCHES.get(flag)
        if n is None:
            i += 1
            continue
        if n == 0:
            out.append(flag)
        elif i + 1 < len(parts) and re.fullmatch(r"[A-Za-z0-9_]{1,16}", parts[i + 1]):
            out += [flag, parts[i + 1]]
            i += 1
        i += 1
    return out


def _no_fa_marker() -> str:
    return os.path.join(models_dir() or ".", ".no-flash-attention")


def no_fa_enabled() -> bool:
    """Flash attention is switched off for this PC (a marker file in the models folder, written the first time a graphics card
    gave nonsense with it: older cards calculate that shader wrongly, the language model then writes garbage)."""
    return os.path.exists(_no_fa_marker())


def _lm_cpu_marker() -> str:
    return os.path.join(models_dir() or ".", ".planning-on-cpu")


def lm_on_cpu_remembered() -> bool:
    """The planning step runs on the processor on this PC (the card has no fast 16-bit maths and calculates it wrongly)."""
    return os.path.exists(_lm_cpu_marker())


def remember_lm_on_cpu() -> None:
    try:
        with open(_lm_cpu_marker(), "w", encoding="utf-8") as f:
            f.write("planning step on the processor: this graphics card has no fast 16-bit maths (fp16: 0)\n")
    except OSError:
        pass


def remember_no_fa() -> None:
    try:
        with open(_no_fa_marker(), "w", encoding="utf-8") as f:
            f.write("flash attention off: the graphics card gave unusable results with it\n")
    except OSError:
        pass


def is_cpp_engine(engine: str | None) -> bool:
    return engine in VARIANTS


def server_exe() -> str | None:
    d = os.environ.get("AMS_ACECPP_DIR", "")
    for name in ("ace-server.exe", "ace-server"):
        p = os.path.join(d, name) if d else ""
        if p and os.path.isfile(p):
            return p
    return None


def models_dir() -> str:
    return os.environ.get("AMS_ACECPP_MODELS", "")


def _ggufs(folder: str | None = None) -> list[str]:
    try:
        return sorted(f for f in os.listdir(folder or models_dir()) if f.lower().endswith(".gguf"))
    except OSError:
        return []


def _stem(name: str) -> str:
    return name[:-5] if name.lower().endswith(".gguf") else name


def pick_dit(names: list[str], engine: str) -> str | None:
    """The DiT file of the variant: the smallest quantisation present (Q4_K_M first)."""
    base = VARIANTS[engine][0]
    found = {}
    for n in names:
        m = re.fullmatch(re.escape(base) + r"-(Q\d\w*|BF16)(?:\.gguf)?", n, re.I)
        if m:
            found[m.group(1).upper()] = n
    for q in QUANT_ORDER:
        if q in found:
            return found[q]
    return next(iter(found.values()), None)


def pick_lm(names: list[str]) -> str | None:
    for size in LM_ORDER:
        hits = sorted(n for n in names if re.match(r"acestep-5Hz-lm-" + re.escape(size) + r"-", n, re.I))
        if hits:
            return hits[0]
    return None


def pick_embedding(names: list[str]) -> str | None:
    return next((n for n in names if n.lower().startswith("qwen3-embedding")), None)


def pick_vae(names: list[str]) -> str | None:
    return next((n for n in names if n.lower().startswith("vae-")), None)


def missing_models(engine: str, folder: str | None = None) -> list[str]:
    """What is missing in the models folder for this variant (empty list: ready)."""
    names = _ggufs(folder)
    out = []
    if pick_dit(names, engine) is None:
        out.append(VARIANTS[engine][1])
    if pick_lm(names) is None:
        out.append("language model")
    if pick_embedding(names) is None:
        out.append("text encoder")
    if pick_vae(names) is None:
        out.append("VAE")
    return out


def installed(engine: str | None = None) -> bool:
    """The program and every model file of the variant (or of at least one variant) are there."""
    if server_exe() is None:
        return False
    if engine:
        return not missing_models(engine)
    return any(not missing_models(e) for e in VARIANTS)


def not_installed_text(engine: str) -> str:
    if server_exe() is None:
        return "The fast ACE-Step engine is not installed. Open Settings → AI Engines, tick it and press Install selected."
    miss = missing_models(engine)
    return ("These model files are missing: " + ", ".join(miss) + ". Open Settings → AI Engines and install again.") if miss else ""


# ── remix / cover: the song to work from goes to /synth as multipart ─────────

def cover_params(closeness: float) -> tuple[str, float]:
    """(task_type, audio_cover_strength) for "how close to the original" 0.1 (free) .. 1.0 (close).
    "cover" runs the source through a lossy tokeniser first, so the music model reinterprets it freely; "cover-nofsq" gives it
    the clean source (stays close to the melody and structure) and, per the engine's documentation, works at 0.2 to 0.5."""
    c = max(0.05, min(1.0, float(closeness)))
    if c < 0.6:
        return "cover", round(0.1 + c * 0.9, 2)                       # 0.15 .. 0.64
    return "cover-nofsq", round(0.2 + (c - 0.6) / 0.4 * 0.3, 2)        # 0.2 .. 0.5


def encode_multipart(parts: list[tuple[str, str, bytes, str]]) -> tuple[bytes, str]:
    """multipart/form-data body from (field, file name, bytes, content type); returns (body, content type header)."""
    import uuid
    boundary = "----ams" + uuid.uuid4().hex
    out = bytearray()
    for field, name, data, ctype in parts:
        out += (f"--{boundary}\r\nContent-Disposition: form-data; name=\"{field}\"; filename=\"{name}\"\r\n"
                f"Content-Type: {ctype}\r\n\r\n").encode()
        out += data + b"\r\n"
    out += f"--{boundary}--\r\n".encode()
    return bytes(out), f"multipart/form-data; boundary={boundary}"


# ── request ───────────────────────────────────────────────────────────────────

def build_request(song: dict, *, lm_model: str = "", synth_model: str = "", adapter: str = "",
                  adapter_scale: float = 1.0) -> dict:
    """The JSON body for /lm from the song dict the Create page fills (see music_gen._run_ace15_job)."""
    lyrics = (song.get("lyrics") or "").strip()
    if song.get("instrumental") or not lyrics:
        lyrics = "[Instrumental]" if song.get("instrumental") else ""
    from services.music_engines import LANG_CODES
    raw_lang = (song.get("language") or "").strip().lower()
    lang = LANG_CODES.get(raw_lang, raw_lang if len(raw_lang) == 2 else "unknown")
    req: dict = {
        "caption": song.get("caption") or "",
        "lyrics": lyrics,
        "duration": float(song.get("seconds") or 0),
        "seed": int(song["seed"]) if song.get("seed") is not None else -1,
        "output_format": "wav16",
        "task_type": "text2music",
        # the language model keeps the style text exactly as typed: with the default (true) it rewrites it ("enriches" it)
        # and the music model gets the rewritten text, which turned techno into something much softer
        "use_cot_caption": False,
    }
    if lang and lang != "unknown":
        req["vocal_language"] = lang
    bpm = song.get("bpm")
    if not bpm:
        # "132 bpm" in the style text: the tempo is then known and the language model has less to guess
        m = re.search(r"(?<![\d.])(\d{2,3})\s*bpm", req["caption"], re.I)
        if m and 50 <= int(m.group(1)) <= 220:
            bpm = int(m.group(1))
    if bpm:
        req["bpm"] = int(bpm)
    if song.get("key"):
        req["keyscale"] = str(song["key"])
    ts = str(song.get("time_signature") or "").strip()
    if ts:
        req["timesignature"] = ts
    steps = int(song.get("steps") or 0)
    if 8 < steps <= 100:
        req["inference_steps"] = steps           # the Turbo models are made for 8 (the default, 0 = automatic)
    if lm_model:
        req["lm_model"] = lm_model
    if synth_model:
        req["synth_model"] = synth_model
    if adapter:
        req["adapter"] = adapter
        req["adapter_scale"] = float(adapter_scale)
    return req


CODES_PER_SECOND = 5            # the language model writes 5 audio codes per second of music


def count_codes(codes) -> int:
    """How many audio codes a planning result carries (a string of numbers, or a list)."""
    if not codes:
        return 0
    if isinstance(codes, (list, tuple)):
        return len(codes)
    return len(re.findall(r"\d+", str(codes)))


def codes_fit(planned: dict, seconds: float) -> bool:
    """The planning result has audio codes for (nearly) the whole song. A language model that stops after a few codes
    makes the music model produce a clip of a few seconds, whatever length was asked for (21 codes = 4 s on a Radeon)."""
    if not planned:
        return False
    want = max(1, int(round(seconds * CODES_PER_SECOND)))
    return count_codes(planned.get("audio_codes")) >= 0.75 * want


def audio_from_multipart(content_type: str, body: bytes) -> bytes:
    """The first audio part of a multipart/mixed answer of /synth (the latent part after it is not needed)."""
    if not content_type.lower().startswith("multipart/"):
        if content_type.lower().startswith("audio/"):
            return body
        raise RuntimeError("The engine answered with %s instead of audio." % (content_type or "nothing"))
    msg = BytesParser(policy=policy.HTTP).parsebytes(b"Content-Type: " + content_type.encode() + b"\r\n\r\n" + body)
    for part in msg.iter_parts():
        if (part.get_content_type() or "").startswith("audio/"):
            data = part.get_payload(decode=True)
            if data:
                return data
    raise RuntimeError("The engine answer had no audio part.")


# ── the server process ────────────────────────────────────────────────────────

def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class Server:
    """ace-server for the length of one job."""

    def __init__(self, models: str, adapters: str = "", log=print, exe: str | None = None, extra: list[str] | None = None):
        self.exe = exe or server_exe()
        if not self.exe:
            raise RuntimeError("The fast ACE-Step engine is not installed.")
        self.models, self.adapters, self.log = models, adapters, log
        self.port = _free_port()
        self.base = f"http://127.0.0.1:{self.port}"
        self.proc: subprocess.Popen | None = None
        self.extra = list(extra or [])
        self.lines: list[str] = []
        self.dit: tuple[int, int] | None = None   # (step, steps) of the music model, read from its "[DiT] Step 3/8" lines: a real progress bar
        self.fp16: bool | None = None       # from the start-up line of the Vulkan backend ("fp16: 0" = no fast 16-bit maths)

    def start(self, timeout: float = 120.0) -> subprocess.Popen:
        cmd = [self.exe, "--models", self.models, "--host", "127.0.0.1", "--port", str(self.port), "--max-batch", "1"]
        if self.adapters and os.path.isdir(self.adapters):
            cmd += ["--adapters", self.adapters]
        extra = parse_extra_args(os.environ.get("AMS_ACECPP_ARGS", ""))
        device = os.environ.get("AMS_ACECPP_DEVICE", "").strip()
        if device and "--device" not in extra:
            cmd += ["--device", device]
        cmd += self.extra + extra
        if extra:
            self.log("[acestep.cpp] extra switches: " + " ".join(extra))
        flags = getattr(subprocess, "CREATE_NO_WINDOW", 0) if sys.platform == "win32" else 0
        self.proc = subprocess.Popen(cmd, cwd=os.path.dirname(self.exe), stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                     creationflags=flags, **({"start_new_session": True} if sys.platform != "win32" else {}))
        threading.Thread(target=self._read, daemon=True).start()
        end = time.time() + timeout
        while time.time() < end:
            if self.proc.poll() is not None:
                raise RuntimeError("The engine program stopped at start: " + self.tail())
            try:
                if self.get_json("/health", timeout=2).get("status") == "ok":
                    return self.proc
            except Exception:  # noqa: BLE001 - not up yet
                time.sleep(0.4)
        self.stop()
        raise RuntimeError("The engine program did not start in time: " + self.tail())

    def _read(self) -> None:
        try:
            for raw in self.proc.stdout:  # type: ignore[union-attr]
                line = raw.decode("utf-8", "replace").rstrip()
                if line:
                    m = re.search(r"\bfp16:\s*(\d)", line)
                    if m and self.fp16 is not False:
                        self.fp16 = m.group(1) == "1"
                    d = re.search(r"\[DiT\]\s+Step\s+(\d+)\s*/\s*(\d+)", line)
                    if d:
                        self.dit = (int(d.group(1)), int(d.group(2)))
                    elif "[VAE]" in line:
                        self.dit = None             # the music model is done: decoding to audio has no step count
                    self.lines.append(line)
                    del self.lines[:-60]
                    self.log("[acestep.cpp] " + line)
        except Exception:  # noqa: BLE001
            pass

    def tail(self, n: int = 6) -> str:
        return " | ".join(self.lines[-n:]) or "(no output)"

    def stop(self) -> None:
        p = self.proc
        if p and p.poll() is None:
            try:
                p.terminate()
                p.wait(timeout=5)
            except Exception:  # noqa: BLE001
                try:
                    p.kill()
                except Exception:  # noqa: BLE001
                    pass

    # HTTP -------------------------------------------------------------------

    def _open(self, req: urllib.request.Request, timeout: float):
        try:
            return urllib.request.urlopen(req, timeout=timeout)
        except urllib.error.HTTPError as e:
            body = e.read()[:400].decode("utf-8", "replace")
            try:
                body = json.loads(body).get("error", body)
            except Exception:  # noqa: BLE001
                pass
            raise RuntimeError(f"Engine error {e.code}: {body}") from None
        except (urllib.error.URLError, OSError) as e:      # the program ended while we were talking to it
            time.sleep(0.3)
            raise RuntimeError(f"The engine program does not answer ({e}): {self.tail()}") from None

    def get_json(self, path: str, timeout: float = 30):
        with self._open(urllib.request.Request(self.base + path), timeout) as r:
            return json.loads(r.read())

    def post_json(self, path: str, body, timeout: float = 60):
        data = json.dumps(body).encode()
        req = urllib.request.Request(self.base + path, data=data, headers={"Content-Type": "application/json"}, method="POST")
        with self._open(req, timeout) as r:
            return json.loads(r.read())

    def post_multipart(self, path: str, request: dict, files: dict[str, str], timeout: float = 600):
        """POST the request JSON and audio files (field -> path) as multipart/form-data (the cover / remix modes of /synth)."""
        parts = [("request", "request.json", json.dumps(request).encode(), "application/json")]
        for field, file_path in files.items():
            with open(file_path, "rb") as f:
                parts.append((field, os.path.basename(file_path) or "audio", f.read(), "application/octet-stream"))
        data, ctype = encode_multipart(parts)
        req = urllib.request.Request(self.base + path, data=data, headers={"Content-Type": ctype}, method="POST")
        with self._open(req, timeout) as r:
            return json.loads(r.read())

    def job(self, path: str, body, on_wait=None, poll: float = 0.5, cancelled=None, files: dict[str, str] | None = None):
        """Submit to /lm or /synth, wait for the job and return (content type, bytes) of its result.
        `files` (field -> path) sends the body as multipart together with those audio files."""
        job_id = str(self.post_multipart(path, body, files)["id"] if files else self.post_json(path, body)["id"])
        started = time.time()
        while True:
            if cancelled and cancelled():
                try:
                    self.post_json(f"/job?id={job_id}&cancel=1", {}, timeout=5)
                except Exception:  # noqa: BLE001
                    pass
                raise RuntimeError("Stopped.")
            if self.proc is not None and self.proc.poll() is not None:
                raise RuntimeError("The engine program stopped: " + self.tail())
            st = self.get_json(f"/job?id={job_id}").get("status")
            if st == "done":
                break
            if st in ("failed", "cancelled"):
                raise RuntimeError(("Stopped." if st == "cancelled" else "The engine failed: " + self.tail()))
            if on_wait:
                on_wait(time.time() - started)
            time.sleep(poll)
        with self._open(urllib.request.Request(self.base + f"/job?id={job_id}&result=1"), 600) as r:
            return r.headers.get("Content-Type", ""), r.read()


# ── generation (same shape as music_engines.generate_ace15) ───────────────────

GPU_LOST_WORDS = ("missing cpy op", "device lost", "device_lost", "vk_error", "out of device memory", "out of memory", "outofdevicememory",
                  "failed to allocate", "alloc failed", "decode failed", "no audio part", "stopped")
MEMORY_WORDS = ("out of device memory", "out of memory", "outofdevicememory", "failed to allocate", "alloc failed", "decode failed", "no audio part")
TRIES_PER_TAKE = 3


def gpu_vram_gb() -> float:
    """Graphics memory of the best card in GB (0 = unknown)."""
    try:
        from services.capabilities import get_report
        return max([float(g.get("vram_gb") or 0) for g in get_report()["machine"]["gpus"]] or [0.0])
    except Exception:  # noqa: BLE001
        return 0.0


def vae_chunk_for(vram_gb: float) -> int:
    """Latent frames per tile when the VAE turns the song into sound. The default of 1024 needed 3.9 GB on a 4 GB
    card and failed; the memory grows with the tile, the speed hardly depends on it."""
    if vram_gb <= 0:
        return 512
    if vram_gb <= 4.5:
        return 256
    if vram_gb <= 6.5:
        return 384
    if vram_gb <= 8.5:
        return 512
    return 1024


def remix_cap_seconds(vram_gb: float) -> float:
    """Longest source song a remix can take on this card (the source is part of the music model's working memory and
    grows with its length: 480 s needed a 1.5 GB buffer on top of the model and failed on a 4 GB card).
    Small cards (4-8 GB) work with shorter songs and take longer; unknown memory: the engine's own error is shown if it fails."""
    if vram_gb <= 0:
        return 600.0
    if vram_gb < 6:
        return 90.0
    if vram_gb < 8:
        return 120.0
    if vram_gb <= 12.5:
        return 150.0
    if vram_gb <= 16.5:
        return 240.0
    return 600.0


REMIX_OVERLAP = 2.0                       # seconds shared by two parts of a long remix (crossfaded)


def remix_parts(secs_src: float, cap: float) -> int:
    """How many pieces a long source song is cut into so that every piece fits the card (1 = in one piece)."""
    if cap <= 0 or secs_src <= cap * 1.05:
        return 1
    return int(-(-secs_src // max(10.0, cap - REMIX_OVERLAP)))


def split_lyrics(lyrics: str, parts: int) -> list[str]:
    """The lyrics sections (blocks separated by empty lines) spread over the pieces by time."""
    blocks = [b for b in re.split(r"\n\s*\n", lyrics or "") if b.strip()]
    if not blocks or parts <= 1:
        return [lyrics or ""] * parts
    out = []
    for k in range(parts):
        a, b = k * len(blocks) // parts, (k + 1) * len(blocks) // parts
        out.append("\n\n".join(blocks[a:b]))
    return out


def cut_source(src: str, start: float, length: float, dest: str) -> None:
    """One piece of the source song as WAV (ffmpeg)."""
    from services.master_export import ffmpeg_exe
    exe = ffmpeg_exe()
    if not exe:
        raise RuntimeError("ffmpeg is needed to cut a long source song into pieces, and could not be found or installed.")
    r = subprocess.run([exe, "-y", "-v", "error", "-ss", "%.3f" % start, "-t", "%.3f" % length, "-i", src, "-ac", "2", "-ar", "44100", "-c:a", "pcm_s16le", dest],
                       capture_output=True, text=True, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if r.returncode != 0 or not os.path.isfile(dest):
        raise RuntimeError("The source song could not be cut: " + (r.stderr or "")[-300:])


def join_wavs(parts: list[bytes], overlap: float) -> bytes:
    """The pieces of a long remix as one WAV, each joined to the one before with a short crossfade."""
    import io
    import wave
    import numpy as np
    chunks, rate, ch = [], 44100, 2
    for raw in parts:
        with wave.open(io.BytesIO(raw)) as w:
            rate, ch = w.getframerate(), w.getnchannels()
            chunks.append(np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").reshape(-1, ch).astype(np.float32))
    n = int(overlap * rate)
    out = chunks[0]
    for c in chunks[1:]:
        k = min(n, len(out), len(c))
        if k > 0:
            fade = np.linspace(0, 1, k, dtype=np.float32)[:, None]
            mixed = out[-k:] * (1 - fade) + c[:k] * fade
            out = np.concatenate([out[:-k], mixed, c[k:]])
        else:
            out = np.concatenate([out, c])
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(ch)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(np.clip(out, -32768, 32767).astype("<i2").tobytes())
    return buf.getvalue()


def explain(tail: str) -> str:
    """The cause in plain words, from the last lines of the engine program."""
    t = tail.lower()
    if "outofdevicememory" in t or "out of device memory" in t:
        return "The graphics card ran out of memory while making the song."
    if "device lost" in t:
        return "The graphics card failed during the song (device lost)."
    return ""


def generate(song: dict, wav_path: str, on_stage=None, on_step=None, on_proc=None, log=print, on_warning=None,
             more: list[dict] | None = None, on_done=None, engine: str = "ace-step-cpp", cancelled=None) -> float:
    """Make the song (and every take in `more`) with acestep.cpp; `on_done(index, seconds)` after each take.

    Older graphics cards sometimes lose the Vulkan device in the middle of a song ("device lost"): the engine program
    ends. A take is then tried again with a fresh program (up to three tries); takes that are finished are kept."""
    if engine not in VARIANTS:
        raise ValueError("Unknown engine: %s" % engine)
    why = not_installed_text(engine)
    if why:
        raise RuntimeError(why)
    folder = models_dir()
    names = _ggufs(folder)
    lm, dit = pick_lm(names), pick_dit(names, engine)
    takes = [{"seed": song.get("seed"), "out": wav_path}] + list(more or [])
    adapter, adapters_dir, scale = "", "", 1.0
    if song.get("lora_path"):
        adapters_dir, adapter = os.path.dirname(song["lora_path"]), os.path.basename(song["lora_path"])
        scale = float(song.get("lora_scale", 1.0))
    stage = on_stage or (lambda *_: None)
    # The planning step (the language model writes lyrics, structure and audio codes) always runs with the small 0.6B
    # language model: without the audio codes the music model makes blurry songs that miss the style (an XL song asked
    # for techno sounded like a ballad). The 1.7B model wrote nonsense on an older Radeon, so the step is skipped (with a
    # note) when only a bigger model is installed. AMS_ACECPP_LM=0 switches it off.
    source_audio = song.get("source_audio") or ""                   # a remix: no planning step, the model works from this song
    use_lm = bool(lm and "0.6b" in lm.lower()) and os.environ.get("AMS_ACECPP_LM", "") != "0" and song.get("plan", True) is not False and not source_audio
    if not use_lm and not source_audio and os.environ.get("AMS_ACECPP_LM", "") != "0" and song.get("plan", True) is not False and on_warning:
        on_warning("The planning step needs the small language model (0.6B): open Settings → AI Engines, tick ACE-Step fast "
                   "and press Install selected once more. The song was made without it and may sound less like your style.")
    state: dict = {"srv": None, "lm": "", "dit": "", "adapter": adapter, "lm_cpu": lm_on_cpu_remembered(), "no_fa": no_fa_enabled(), "chunk": int(os.environ.get("AMS_ACECPP_VAE_CHUNK") or vae_chunk_for(gpu_vram_gb())),
             }
    if source_audio:
        vram = gpu_vram_gb()
        cap, secs_src = remix_cap_seconds(vram), float(song.get("source_seconds") or song.get("seconds") or 0)
        if secs_src > cap * 1.05:
            n_parts = remix_parts(secs_src, cap)
            msg = ("This song is %d s long; a card with %.0f GB graphics memory takes about %d s at once. The remix is made in %d parts "
                   "and joined (it takes longer)." % (secs_src, vram, cap, n_parts))
            log("[acestep.cpp] " + msg)
            if on_warning:
                on_warning(msg)

    def start() -> Server:
        old = state["srv"]
        if old is not None:
            old.stop()
        srv = Server(folder, adapters_dir, log=log, extra=["--vae-chunk", str(state["chunk"]), "--vae-overlap", "64"] + (["--no-fa"] if state["no_fa"] else []))
        state["srv"] = srv
        proc = srv.start()
        if on_proc:
            on_proc(proc)
        props: dict = {}
        try:
            props = srv.get_json("/props")
        except Exception:  # noqa: BLE001 - only used to spell the file names the way the server lists them
            pass
        models = props.get("models", {}) if isinstance(props, dict) else {}

        def spell(file: str | None, kind: str) -> str:
            if not file:
                return ""
            for entry in models.get(kind, []) or []:
                if _stem(entry).lower() == _stem(file).lower():
                    return entry
            return file

        state["lm"], state["dit"] = spell(lm, "lm"), spell(dit, "dit")
        if srv.fp16 is False and not state["lm_cpu"] and os.environ.get("AMS_ACECPP_LM_GPU", "") != "1":
            # A card without fast 16-bit maths (old Radeons) calculates the language model wrongly: it writes audio codes of the
            # right number but without meaning, and the music model turns them into babble. The processor plans correctly.
            log("[acestep.cpp] this card has no fast 16-bit maths (fp16: 0): the planning step is done on the processor")
            state["lm_cpu"] = True
            remember_lm_on_cpu()
        return srv

    def plan_on_cpu(body: dict, prefix: str) -> dict:
        """The planning step on the processor: a second program started with --device CPU for this one step. Some graphics
        cards calculate the language model wrongly (it then writes nonsense and no audio codes)."""
        stage("render", prefix + "planning the song on the processor (slower)")
        cpu = Server(folder, "", log=log, extra=["--device", "CPU"])
        try:
            cpu.start()
            if on_proc:
                on_proc(cpu.proc)
            _, raw = cpu.job("/lm", body, cancelled=cancelled, on_wait=lambda s: stage("render", prefix + "planning the song on the processor, %d s" % s))
        finally:
            cpu.stop()
        plan = json.loads(raw)
        return plan[0] if isinstance(plan, list) and plan else (plan if isinstance(plan, dict) else {})

    def one_take(i: int, take: dict, prefix: str) -> float:
        srv = state["srv"]
        body = build_request(dict(song, seed=take["seed"]), lm_model=state["lm"], synth_model=state["dit"],
                             adapter=state["adapter"], adapter_scale=scale)
        item = dict(body)
        if use_lm:
            planned: dict = {}
            secs = float(song.get("seconds") or 0) or 60.0
            if not state["lm_cpu"]:
                stage("render", prefix + "planning the song (lyrics and structure)")
                _, raw = srv.job("/lm", body, cancelled=cancelled, on_wait=lambda s: stage("render", prefix + "planning the song, %d s" % s))
                plan = json.loads(raw)
                planned = plan[0] if isinstance(plan, list) and plan else (plan if isinstance(plan, dict) else {})
                if srv.fp16 is False and os.environ.get("AMS_ACECPP_LM_GPU", "") != "1":
                    # the card only reported "fp16: 0" while loading the language model: its codes cannot be trusted
                    log("[acestep.cpp] this card has no fast 16-bit maths (fp16: 0): the planning result is dropped and redone on the processor")
                    state["lm_cpu"] = True
                    remember_lm_on_cpu()
                    planned = {}
            if not codes_fit(planned, secs) and not state["lm_cpu"] and not state["no_fa"]:
                # first try the same card with flash attention off: older cards calculate that routine wrongly (the language model
                # writes nonsense, the music model blurs), and "auto" in other programs switches it off for them
                msg = "The graphics card gave no usable planning result with flash attention; trying again with it switched off."
                log("[acestep.cpp] " + msg)
                if on_warning:
                    on_warning(msg)
                state["no_fa"] = True
                stage("load", prefix + "restarting the engine without flash attention")
                state["srv"].stop()
                srv2 = start()
                stage("render", prefix + "planning the song (flash attention off)")
                _, raw = srv2.job("/lm", body, cancelled=cancelled, on_wait=lambda s: stage("render", prefix + "planning the song, %d s" % s))
                plan = json.loads(raw)
                planned = plan[0] if isinstance(plan, list) and plan else (plan if isinstance(plan, dict) else {})
                if codes_fit(planned, secs):
                    remember_no_fa()                                  # kept for the next songs and the next starts of the app
                    log("[acestep.cpp] flash attention stays off on this PC")
            if not codes_fit(planned, secs):
                # still nothing usable from the graphics card (no codes, or far too few for the length): the processor plans, and
                # once it does, it does it for the next songs too
                if not state["lm_cpu"]:
                    msg = "The graphics card gave no usable planning result; the planning step is done on the processor (slower)."
                    log("[acestep.cpp] " + msg)
                    if on_warning:
                        on_warning(msg)
                    state["lm_cpu"] = True
                lm_body = dict(body)
                lm_body.pop("adapter", None)
                lm_body.pop("adapter_scale", None)
                try:
                    planned = plan_on_cpu(lm_body, prefix)
                except RuntimeError as e:
                    log("[acestep.cpp] planning on the processor failed: %s" % e)
                    planned = {}
            if codes_fit(planned, secs):
                log("[acestep.cpp] plan: %s codes (%s different), bpm %s, key %s, caption: %s" % (
                    count_codes(planned.get("audio_codes")), len(set(re.findall(r"\d+", str(planned.get("audio_codes"))))),
                    planned.get("bpm"), planned.get("keyscale"), str(planned.get("caption"))[:200]))
                item = dict(planned)
            else:
                # no usable codes anywhere: what the user typed goes to the music model unchanged, which works without the planning step
                msg = "The planning step gave no usable result; the song was made without it."
                log("[acestep.cpp] " + msg)
                if on_warning:
                    on_warning(msg)
        item.update(output_format="wav16", synth_model=state["dit"], seed=body["seed"])
        if body.get("inference_steps"):
            item["inference_steps"] = body["inference_steps"]
        item.pop("lm_model", None)
        if state["adapter"]:
            item.update(adapter=state["adapter"], adapter_scale=scale)
        else:
            item.pop("adapter", None)
            item.pop("adapter_scale", None)
        stage("render", prefix + "making the music")
        srv = state["srv"]                                          # the engine may have been restarted above
        files = None
        if source_audio:
            task, strength = cover_params(song.get("source_strength", 0.7))
            item.update(task_type=task, audio_cover_strength=strength)
            files = {"audio": source_audio}
            if task == "cover-nofsq":
                files["ref_audio"] = source_audio                    # "pass the same file as the reference for the best result"
            log("[acestep.cpp] remix of %s: %s, source strength %s" % (os.path.basename(source_audio), task, strength))
        srv.dit = None

        def synth_wait(s: float) -> None:
            stage("render", prefix + "making the music, %d s" % s)
            if on_step and srv.dit:
                on_step(srv.dit[0], srv.dit[1])         # after the stage text: the stage call clears the step

        secs_src = float(song.get("source_seconds") or 0)
        n_parts = remix_parts(secs_src, remix_cap_seconds(gpu_vram_gb())) if source_audio else 1
        if n_parts > 1:
            # a long source song on a small card: cut into pieces that fit, remix each, join them with a short crossfade
            import tempfile
            seg = secs_src / n_parts
            lyr = split_lyrics(str(item.get("lyrics") or ""), n_parts)
            pieces: list[bytes] = []
            with tempfile.TemporaryDirectory(prefix="ams_remix_") as tmp:
                for k in range(n_parts):
                    a = max(0.0, k * seg - (REMIX_OVERLAP / 2 if k else 0))
                    b = min(secs_src, (k + 1) * seg + (REMIX_OVERLAP / 2 if k < n_parts - 1 else 0))
                    f = os.path.join(tmp, "part%d.wav" % k)
                    cut_source(source_audio, a, b - a, f)
                    part = dict(item, duration=int(round(b - a)))
                    if "lyrics" in item:
                        part["lyrics"] = lyr[k]
                    stage("render", prefix + "remix part %d of %d" % (k + 1, n_parts))
                    srv.dit = None
                    pf = {"audio": f}
                    if files and "ref_audio" in files:
                        pf["ref_audio"] = f
                    ct, rw = srv.job("/synth", part, files=pf, cancelled=cancelled,
                                     on_wait=lambda s, k=k: stage("render", prefix + "remix part %d of %d, %d s" % (k + 1, n_parts, s)))
                    pieces.append(audio_from_multipart(ct, rw))
            audio = join_wavs(pieces, REMIX_OVERLAP)
            os.makedirs(os.path.dirname(os.path.abspath(take["out"])), exist_ok=True)
            with open(take["out"], "wb") as f:
                f.write(audio)
            return secs_src
        ctype, raw = srv.job("/synth", item, files=files, cancelled=cancelled, on_wait=synth_wait)
        audio = audio_from_multipart(ctype, raw)
        os.makedirs(os.path.dirname(os.path.abspath(take["out"])), exist_ok=True)
        with open(take["out"], "wb") as f:
            f.write(audio)
        return float(item.get("duration") or song.get("seconds") or 0)

    first: float | None = None
    try:
        stage("load", "starting the fast ACE-Step engine")
        srv = start()
        log("[acestep.cpp] VAE tiles of %d frames" % state["chunk"])
        log("[acestep.cpp] %s | DiT %s | %s | %s s" % (VARIANTS[engine][1], state["dit"], "with the planning step (LM %s)" % state["lm"] if use_lm else "music model only", song.get("seconds")))
        for i, take in enumerate(takes):
            prefix = ("Song %d of %d: " % (i + 1, len(takes))) if len(takes) > 1 else ""
            t0 = time.time()
            for attempt in range(1, TRIES_PER_TAKE + 1):
                try:
                    secs = one_take(i, take, prefix)
                    break
                except RuntimeError as e:
                    text = (str(e) + " " + srv.tail()).lower()
                    retry = not ((cancelled and cancelled()) or str(e) == "Stopped." or attempt == TRIES_PER_TAKE
                                 or not any(w in text for w in GPU_LOST_WORDS))
                    if not retry:
                        why = explain(srv.tail())
                        if why and why not in str(e):
                            raise RuntimeError(why + " (" + str(e) + ")") from None
                        raise
                    if "missing cpy op" in text and state["adapter"]:
                        # the Vulkan program cannot merge a LoRA into the 4-bit model: the song is made without it
                        msg = "The LoRA cannot be used with the 4-bit model on this graphics card (the Vulkan engine cannot merge it yet); the song is made without it."
                        state["adapter"] = ""
                        log("[acestep.cpp] " + msg)
                        if on_warning:
                            on_warning(msg)
                        stage("load", prefix + "restarting the engine without the LoRA")
                        time.sleep(1)
                        srv = start()
                        continue
                    memory = any(w in text for w in MEMORY_WORDS)
                    if memory and state["chunk"] > 128:
                        state["chunk"] = max(128, state["chunk"] // 2)
                    msg = "The graphics card failed during song %d (%s); the engine was started again%s and the song is tried again." % (
                        i + 1, "out of memory" if memory else "device lost",
                        " with smaller tiles for the last step" if memory else "")
                    log("[acestep.cpp] " + msg)
                    if on_warning:
                        on_warning(msg)
                    stage("load", prefix + "restarting the engine after a graphics card error")
                    time.sleep(2)
                    srv = start()
            log("[acestep.cpp] take %d ready in %.1f s" % (i + 1, time.time() - t0))
            if i == 0:
                first = secs
            if on_done:
                on_done(i, secs)
    finally:
        if state["srv"] is not None:
            state["srv"].stop()
    if first is None:
        raise RuntimeError("The engine made no song.")
    return first
