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


# Windows takes a graphics card away from a program ("device lost") when one piece of work keeps it busy for more than two
# seconds. The engine sends up to 100 operations of the music model in one piece: on an old card that is too long for songs
# from about 3 minutes with the XL model (Radeon R9 290, 28.12.2026). Smaller pieces give exactly the same song.
WORK_PIECES: list[dict[str, str]] = [
    {},
    {"GGML_VK_MAX_NODES_PER_SUBMIT": "4"},                                                                        # old cards, always
    {"GGML_VK_MAX_NODES_PER_SUBMIT": "1", "GGML_VK_SERIALIZE_SUBMISSIONS": "1", "DIT_SCORES_MB": "64"},            # after a "device lost"
    {"GGML_VK_MAX_NODES_PER_SUBMIT": "1", "GGML_VK_SERIALIZE_SUBMISSIONS": "1", "DIT_SCORES_MB": "32", "GGML_VK_DISABLE_FUSION": "1"},
]


def _pieces_marker() -> str:
    return os.path.join(models_dir() or ".", ".graphics-small-pieces")


def pieces_remembered() -> int:
    """How small the pieces of work for the graphics card are on this PC (index in WORK_PIECES)."""
    base = 1 if lm_on_cpu_remembered() else 0
    try:
        with open(_pieces_marker(), encoding="utf-8") as f:
            return max(base, min(len(WORK_PIECES) - 1, int(f.read(4).strip() or 0)))
    except (OSError, ValueError):
        return base


def remember_pieces(level: int) -> None:
    try:
        with open(_pieces_marker(), "w", encoding="utf-8") as f:
            f.write("%d\n" % level)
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


def source_wav(path: str) -> bytes:
    """The song to remix as a 16-bit stereo WAV of at most 48 kHz. The engine reads only WAV and MP3 and answers anything else
    (FLAC, the format of the library, OGG, M4A, AIFF) with "Failed to decode audio"; it works at 48 kHz itself and takes at most 256 MB."""
    import io
    import soundfile as sf
    from services.audio_save import _decode_with_ffmpeg
    from services.library import resample
    tmp = None
    try:
        try:
            data, sr = sf.read(path, dtype="float32", always_2d=True)
        except Exception:  # noqa: BLE001 - a format soundfile cannot read (m4a, aac): ffmpeg
            tmp = _decode_with_ffmpeg(path)
            if not tmp:
                raise RuntimeError("The song “%s” could not be read. Save it as WAV, FLAC or MP3 and choose it again." % os.path.basename(path)) from None
            data, sr = sf.read(tmp, dtype="float32", always_2d=True)
    finally:
        if tmp and os.path.exists(tmp):
            os.unlink(tmp)
    data = data[:, :2]
    if sr > 48000:
        data, sr = resample(data, sr, 48000), 48000
    out = io.BytesIO()
    sf.write(out, data, sr, format="WAV", subtype="PCM_16")
    return out.getvalue()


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
        lyrics = (song.get("form") or "[Instrumental]") if song.get("instrumental") else ""       # form: the parts of a remix, "[Intro]", "[Drop]" ...
    from services.music_engines import LANG_CODES
    raw_lang = (song.get("language") or "").strip().lower()
    lang = LANG_CODES.get(raw_lang, raw_lang if len(raw_lang) == 2 else "unknown")
    req: dict = {
        "caption": song.get("caption") or "",
        "lyrics": lyrics,
        "duration": float(song.get("seconds") or 0),
        "seed": int(song["seed"]) if song.get("seed") is not None else -1,
        # the planning step has a seed of its own, random unless it is sent: the same seed then gave another song (issue #478)
        "lm_seed": int(song["seed"]) if song.get("seed") is not None else -1,
        "output_format": "wav16",
        "peak_clip": 0,      # by default the engine makes the song louder and cuts off its highest peaks: heard as crackling (issue #478)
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

    def __init__(self, models: str, adapters: str = "", log=print, exe: str | None = None, extra: list[str] | None = None,
                 env: dict[str, str] | None = None):
        self.exe = exe or server_exe()
        if not self.exe:
            raise RuntimeError("The fast ACE-Step engine is not installed.")
        self.models, self.adapters, self.log = models, adapters, log
        self.port = _free_port()
        self.base = f"http://127.0.0.1:{self.port}"
        self.proc: subprocess.Popen | None = None
        self.extra = list(extra or [])
        self.env = dict(env or {})
        self.mark: float | None = None      # when the music model started or finished its last step (to see how long the card worked before it failed)
        self.lines: list[str] = []
        self.dit: tuple[int, int] | None = None   # (step, steps) of the music model, read from its "[DiT] Step 3/8" lines: a real progress bar
        self.merging = False                # a LoRA is being worked into the 4-bit model on the processor (about half a minute)
        self.fp16: bool | None = None       # from the start-up line of the Vulkan backend ("fp16: 0" = no fast 16-bit maths)

    def command(self) -> list[str]:
        cmd = [self.exe, "--models", self.models, "--host", "127.0.0.1", "--port", str(self.port), "--max-batch", "1"]
        if self.adapters and os.path.isdir(self.adapters):
            cmd += ["--adapters", self.adapters]
        extra = parse_extra_args(os.environ.get("AMS_ACECPP_ARGS", ""))
        device = os.environ.get("AMS_ACECPP_DEVICE", "").strip()
        if device and "--device" not in extra:
            cmd += ["--device", device]
        if extra:
            self.log("[acestep.cpp] extra switches: " + " ".join(extra))
        return cmd + self.extra + extra

    def start(self, timeout: float = 120.0) -> subprocess.Popen:
        cmd = self.command()
        flags = getattr(subprocess, "CREATE_NO_WINDOW", 0) if sys.platform == "win32" else 0
        self.proc = subprocess.Popen(cmd, cwd=os.path.dirname(self.exe), stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                     env={**self.env, **os.environ}, creationflags=flags, **({"start_new_session": True} if sys.platform != "win32" else {}))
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
                    if d or "[DiT] Solver" in line:
                        now = time.time()
                        if d and self.mark:
                            line += " (%.1f s)" % (now - self.mark)     # how long the card needed for this step
                        self.mark = now
                    elif "device lost" in line and self.mark:
                        line += " (%.1f s after %s)" % (time.time() - self.mark, "step %d of %d" % self.dit if self.dit else "the start of the music model")
                    if d:
                        self.dit = (int(d.group(1)), int(d.group(2)))
                        if self.dit[0] == 2:
                            threading.Thread(target=self._note_memory, daemon=True).start()
                    elif "[Adapter] merging on the CPU" in line or "[Adapter] Merge time" in line:
                        self.merging = "Merge time" not in line
                    elif "[VAE]" in line:
                        self.dit = None             # the music model is done: decoding to audio has no step count
                    self.lines.append(line)
                    del self.lines[:-60]
                    self.log("[acestep.cpp] " + line)
        except Exception:  # noqa: BLE001
            pass

    def _note_memory(self) -> None:
        """One line per song in the log (Windows): is the graphics memory full, so that a part of the song is worked on in the
        computer's memory? That is many times slower."""
        try:
            from services.gpu_usage import adapter_memory
            used = adapter_memory()
            if used:
                self.log("[acestep.cpp] graphics memory during the song: %.2f GB on the card, %.2f GB in the computer's memory" % used)
        except Exception:  # noqa: BLE001 - only a note
            pass

    def alive(self) -> bool:
        return self.proc is not None and self.proc.poll() is None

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

    def post_multipart(self, path: str, request: dict, files: dict[str, bytes], timeout: float = 600):
        """POST the request JSON and audio files (field -> WAV bytes) as multipart/form-data (the cover / remix modes of /synth)."""
        parts = [("request", "request.json", json.dumps(request).encode(), "application/json")]
        for field, wav in files.items():
            parts.append((field, "source.wav", wav, "application/octet-stream"))
        data, ctype = encode_multipart(parts)
        req = urllib.request.Request(self.base + path, data=data, headers={"Content-Type": ctype}, method="POST")
        with self._open(req, timeout) as r:
            return json.loads(r.read())

    def job(self, path: str, body, on_wait=None, poll: float = 0.5, cancelled=None, files: dict[str, bytes] | None = None):
        """Submit to /lm or /synth, wait for the job and return (content type, bytes) of its result.
        `files` (field -> WAV bytes) sends the body as multipart together with those audio files."""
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


DESKTOP_MB = 600            # graphics memory that is left for Windows, the browser and the driver


def remix_needs_mb(xl: bool, seconds: float, model_mb: float) -> float:
    """Graphics memory of a remix of `seconds` in MB: the music model and its working memory. The source song itself needs almost
    nothing (measured 25.12.2026 with the 4-bit models: encoding it 1 GB at most, tile by tile, before the music model is loaded).
    Working memory measured: Turbo 579 MB for 240 s and 1512 MB for 600 s, XL 855 and 2200 MB. Without flash attention (older cards)
    it is the same since engine build 3 (28.12.2026: Turbo 581 and 1409 MB, XL 832 and 2249 MB; 1652 MB for 185 s before). About
    480 MB of the model file are the text parts, which are gone before the music model is loaded."""
    per = 3.42 if xl else 2.3
    return max(0.0, model_mb - 480) + per * seconds + 0.0004 * seconds ** 2


def explain(tail: str) -> str:
    """The cause in plain words, from the last lines of the engine program."""
    t = tail.lower()
    if "outofdevicememory" in t or "out of device memory" in t:
        return "The graphics card ran out of memory while making the song."
    if "device lost" in t:
        return "The graphics card was reset by the system during the song (device lost). A shorter song or the smaller Turbo model needs less of it."
    return ""


def generate(song: dict, wav_path: str, on_stage=None, on_step=None, on_proc=None, log=print, on_warning=None,
             more: list[dict] | None = None, on_done=None, engine: str = "ace-step-cpp", cancelled=None, free_card: bool = False) -> float:
    """Make the song (and every take in `more`) with acestep.cpp; `on_done(index, seconds)` after each take.
    `free_card`: the program ends before `on_done` (it keeps its last model on the graphics card, and the voice exchange that
    follows there needs the memory: 4 GB cards) and is started again for the next take.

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
    state: dict = {"srv": None, "lm": "", "dit": "", "adapter": adapter, "lm_cpu": lm_on_cpu_remembered(), "no_fa": no_fa_enabled(), "pieces": pieces_remembered(), "chunk": int(os.environ.get("AMS_ACECPP_VAE_CHUNK") or vae_chunk_for(gpu_vram_gb())),
             }
    state["file"] = dit

    def smaller_step(why: str) -> bool:
        """A song that is too big for the graphics card: first the smaller Turbo model on the card (minutes), only then the
        processor (hours). False when there is nothing left to try."""
        turbo = pick_dit(names, "ace-step-cpp")
        if state.get("synth_cpu"):
            return False
        if turbo and "-xl-" in (state["file"] or "").lower():
            state["file"] = turbo
            msg = why + ": it is made with the smaller Turbo model on the graphics card."
            if state["adapter"]:
                state["adapter"] = ""
                msg += " The LoRA belongs to the big model and is left out."
        else:
            state["synth_cpu"] = True
            msg = why + ": it is made on the processor (this can take hours). A shorter song is much quicker."
        log("[acestep.cpp] " + msg)
        if on_warning:
            on_warning(msg)
        return True

    source_bytes = source_wav(source_audio) if source_audio else b""       # before the engine starts: a file that cannot be read is said at once
    if source_audio:
        vram, secs_src = gpu_vram_gb(), float(song.get("source_seconds") or song.get("seconds") or 0)

        def fits(file: str) -> bool:
            try:
                size = os.path.getsize(os.path.join(folder, file if file.lower().endswith(".gguf") else file + ".gguf")) / 1048576
            except OSError:
                return True
            return vram <= 0 or remix_needs_mb("-xl-" in file.lower(), secs_src, size) <= vram * 1024 - DESKTOP_MB
        while dit and not state.get("synth_cpu") and not fits(state["file"]):
            smaller_step("This song (%d s) does not fit the %.0f GB graphics memory with this model" % (secs_src, vram))

    def start() -> Server:
        old = state["srv"]
        if old is not None:
            old.stop()
        srv = Server(folder, adapters_dir, log=log, extra=["--vae-chunk", str(state["chunk"]), "--vae-overlap", "64"] + (["--no-fa"] if state["no_fa"] else []) + (["--device", "CPU"] if state.get("synth_cpu") else []),
                     env=WORK_PIECES[state["pieces"]])
        if state["pieces"]:
            log("[acestep.cpp] the graphics card gets its work in small pieces (level %d)" % state["pieces"])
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

        state["lm"], state["dit"] = spell(lm, "lm"), spell(state["file"], "dit")
        if srv.fp16 is False and not state["lm_cpu"] and os.environ.get("AMS_ACECPP_LM_GPU", "") != "1":
            # A card without fast 16-bit maths (old Radeons) calculates the language model wrongly: it writes audio codes of the
            # right number but without meaning, and the music model turns them into babble. The processor plans correctly.
            log("[acestep.cpp] this card has no fast 16-bit maths (fp16: 0): the planning step is done on the processor")
            state["lm_cpu"] = True
            state["pieces"] = max(1, state["pieces"])                # an old card: from the next start of the engine on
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

    def plan_on_card(srv: Server, body: dict, waiting: str) -> dict:
        """The planning step on the graphics card. A card that crashes the program in this step (issue #471, RTX 2080 Ti) gives an
        empty plan, like a card that writes nonsense: the caller then goes on without flash attention or on the processor."""
        try:
            _, raw = srv.job("/lm", body, cancelled=cancelled, on_wait=lambda s: stage("render", waiting + ", %d s" % s))
        except RuntimeError as e:
            text = str(e).lower()
            if (cancelled and cancelled()) or str(e) == "Stopped." or not ("does not answer" in text or any(w in text for w in GPU_LOST_WORDS)):
                raise
            state["plan_crash"] = True
            state["plan_memory"] = any(w in text for w in MEMORY_WORDS)
            log("[acestep.cpp] the program ended in the planning step: %s" % e)
            return {}
        plan = json.loads(raw)
        return plan[0] if isinstance(plan, list) and plan else (plan if isinstance(plan, dict) else {})

    def one_take(i: int, take: dict, prefix: str) -> float:
        srv = state["srv"]
        body = build_request(dict(song, seed=take["seed"]), lm_model=state["lm"], synth_model=state["dit"],
                             adapter=state["adapter"], adapter_scale=scale)
        item = dict(body)
        if use_lm:
            planned: dict = state.get("plans", {}).get(i) or {}      # the card failed while making the music: the plan of this song is still good
            secs = float(song.get("seconds") or 0) or 60.0
            if planned:
                log("[acestep.cpp] the finished plan of this song is used again")
            elif not state["lm_cpu"]:
                stage("render", prefix + "planning the song (lyrics and structure)")
                planned = plan_on_card(srv, body, prefix + "planning the song")
                if srv.fp16 is False and os.environ.get("AMS_ACECPP_LM_GPU", "") != "1":
                    # the card only reported "fp16: 0" while loading the language model: its codes cannot be trusted
                    log("[acestep.cpp] this card has no fast 16-bit maths (fp16: 0): the planning result is dropped and redone on the processor")
                    state["lm_cpu"] = True
                    remember_lm_on_cpu()
                    planned = {}
            if not codes_fit(planned, secs) and not state["lm_cpu"] and not state["no_fa"] and not state.get("plan_memory"):
                # first try the same card with flash attention off: older cards calculate that routine wrongly (the language model
                # writes nonsense, the music model blurs), and "auto" in other programs switches it off for them
                msg = ("The engine crashed on the graphics card during the planning step; trying again with flash attention switched off."
                       if state.get("plan_crash") else
                       "The graphics card gave no usable planning result with flash attention; trying again with it switched off.")
                log("[acestep.cpp] " + msg)
                if on_warning:
                    on_warning(msg)
                state["no_fa"] = True
                stage("load", prefix + "restarting the engine without flash attention")
                state["srv"].stop()
                srv2 = start()
                stage("render", prefix + "planning the song (flash attention off)")
                planned = plan_on_card(srv2, body, prefix + "planning the song")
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
                state.setdefault("plans", {})[i] = planned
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
        item.update(output_format="wav16", peak_clip=0, synth_model=state["dit"], seed=body["seed"])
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
        if state.pop("plan_crash", False) and not srv.alive():      # it crashed while planning and the processor made the plan
            stage("load", prefix + "restarting the engine")
            srv = start()
            stage("render", prefix + "making the music")
        files = None
        if source_audio:
            task, strength = cover_params(song.get("source_strength", 0.7))
            item.update(task_type=task, audio_cover_strength=strength)
            files = {"audio": source_bytes}
            if task == "cover-nofsq":
                files["ref_audio"] = source_bytes                    # "pass the same file as the reference for the best result"
            log("[acestep.cpp] remix of %s: %s, source strength %s" % (os.path.basename(source_audio), task, strength))
        srv.dit = None

        def synth_wait(s: float) -> None:
            if state.get("synth_cpu") and not srv.dit:
                # on the processor the first step of a long song takes many minutes: say so, with the running time, instead of looking frozen
                stage("render", prefix + "making the music on the processor, %d:%02d running; the first step has not finished yet "
                      "(a long song takes hours), a time estimate appears after it" % (s // 60, s % 60))
            elif srv.merging:
                stage("render", prefix + "working the LoRA into the model, %d s" % s)
            else:
                stage("render", prefix + "making the music, %d s" % s)
            if on_step and srv.dit:
                on_step(srv.dit[0], srv.dit[1])         # after the stage text: the stage call clears the step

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
            if state["srv"] is None:
                srv = start()
            tries = TRIES_PER_TAKE + (2 if source_audio else 0)      # a remix has two more ways: the smaller model and the processor
            if not source_audio and TRIES_PER_TAKE > 1 and "-xl-" in (state["file"] or "").lower() and pick_dit(names, "ace-step-cpp"):
                tries += 1                                           # a song with the XL model has one: the smaller model
            for attempt in range(1, tries + 1):
                try:
                    secs = one_take(i, take, prefix)
                    break
                except RuntimeError as e:
                    text = (str(e) + " " + srv.tail()).lower()
                    retry = not ((cancelled and cancelled()) or str(e) == "Stopped." or attempt == tries
                                 or not any(w in text for w in GPU_LOST_WORDS))
                    if not retry:
                        why = explain(srv.tail())
                        if why and why not in str(e):
                            raise RuntimeError(why + " (" + str(e) + ")") from None
                        raise
                    if "missing cpy op" in text and state["adapter"]:
                        # build 1 of the program cannot merge a LoRA into the 4-bit model on Vulkan: the song is made without it
                        msg = ("The LoRA cannot be used: the engine program is an older one, so the song is made without the LoRA. Start the app again "
                               "with an internet connection; it then updates the program by itself.")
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
                    # the music model itself does not fit into the graphics memory: trying the same again would fail again
                    full = "[dit] fatal: failed to allocate graph" in text
                    small = pick_dit(names, "ace-step-cpp")
                    if full and not source_audio and (not small or state["file"] == small):
                        raise RuntimeError("This song needs more graphics memory than the card has. Make it shorter (%d seconds did not fit)."
                                           % float(song.get("seconds") or 0)) from None
                    lost = "device lost" in text and not memory
                    why = ""                                         # a reason to go on with the smaller model (a remix: also with the processor)
                    if full:
                        why = "This song needs more graphics memory than the card has"
                    elif lost and state["pieces"] < len(WORK_PIECES) - 1 and not state.get("synth_cpu"):
                        state["pieces"] = max(2, state["pieces"] + 1)            # the same model with smaller pieces of work first
                    elif lost and (source_audio or small and "-xl-" in (state["file"] or "").lower()):
                        why = "The graphics card failed several times"
                    elif source_audio and attempt >= 2:
                        why = "The graphics card failed twice"
                    if why and smaller_step(why):
                        stage("load", prefix + "restarting the engine after a graphics card error")
                        time.sleep(2)
                        srv = start()
                        continue
                    msg = "The graphics card failed during song %d (%s); the engine was started again%s and the song is tried again." % (
                        i + 1, "out of memory" if memory else "device lost",
                        " with smaller tiles for the last step" if memory else " with smaller pieces of work" if lost else "")
                    log("[acestep.cpp] " + msg)
                    if on_warning:
                        on_warning(msg)
                    stage("load", prefix + "restarting the engine after a graphics card error")
                    time.sleep(2)
                    srv = start()
            log("[acestep.cpp] take %d ready in %.1f s" % (i + 1, time.time() - t0))
            if state["pieces"] > 1 and state["lm_cpu"] and not state.get("synth_cpu") and state["pieces"] != pieces_remembered():
                remember_pieces(state["pieces"])                     # old cards only: the next songs start with what worked
            if i == 0:
                first = secs
            if free_card and on_done:
                srv.stop()
                state["srv"] = None
            if on_done:
                on_done(i, secs)
    finally:
        if state["srv"] is not None:
            state["srv"].stop()
    if first is None:
        raise RuntimeError("The engine made no song.")
    return first
