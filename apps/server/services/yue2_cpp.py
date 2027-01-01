"""YuE2 for remixes: yue2.cpp (MIT, Vulkan or the processor), run as acemusic_cpp.py runs ACE Music v1 Flash. The program comes from this
project's workflow yue2-cpp.yml, the model files from Hugging Face.

The model is free for NON-COMMERCIAL use only (CC BY-NC 4.0): the app says so where it is chosen and with the finished remix, and a paid
version of the app leaves this engine out. The owner called its first sample "a real remix" (1.1.2027).

It gets the style in words and the score that acemusic_cpp writes for a remix: the form, the chords of the song, a riff in the drops. It writes
the music as codes (25 a second), works them out in steps, in pieces that fit into the memory, and turns them into sound."""
from __future__ import annotations

import os
import random
import re
import sys
import time

from services import acemusic_cpp

ENGINE_ID = "yue2-cpp"
NAME, PROGRAM = "YuE2", "yue2.cpp"
NOT_INSTALLED = "YuE2 is not installed. Open Settings → AI Engines, tick it and press Install selected."
REMIX_ONLY = "YuE2 makes remixes only so far. Choose another model for a song."
RIGHTS = "Made with YuE2: this remix is for non-commercial use only (licence of the model, CC BY-NC 4.0)."
PARTS = {"model": r"YuE2-3B-Q.*\.gguf$", "vae": r"YuE2-Vae-F32\.gguf$"}
CODES_PER_SECOND = 25
LONGEST = 330                            # seconds: the model stops at 360, and a remix gets a few bars more than asked for
STEPS = 32                               # as its makers use it, and as in the sample the owner liked
CONTEXT = 24576                          # tokens the model can look at
TRIES = 3


def server_exe() -> str | None:
    folder = os.environ.get("AMS_YUE2_DIR", "").strip()
    path = os.path.join(folder, "yue-server.exe" if sys.platform == "win32" else "yue-server")
    return path if folder and os.path.isfile(path) else None


def models() -> dict[str, str]:
    """part → file, of those that are there (the smallest when there are several)"""
    folder = os.environ.get("AMS_YUE2_MODELS", "").strip()
    try:
        names = os.listdir(folder) if folder else []
    except OSError:
        return {}
    found = {part: [os.path.join(folder, n) for n in names if re.match(pattern, n, re.I)] for part, pattern in PARTS.items()}
    return {part: min(files, key=os.path.getsize) for part, files in found.items() if files}


def installed() -> bool:
    return bool(server_exe()) and len(models()) == len(PARTS)


def build_request(song: dict, seed: int | None) -> dict:
    """a remix → the request of yue2.cpp. The lyrics are the form of the track, without a word to sing."""
    seed = int(seed if seed is not None else random.randint(0, 2**31 - 1))
    style, score = (song.get("caption") or "").strip(), song.get("score") or ""
    if "instrumental" not in style.lower():
        style = ", ".join(filter(None, [style, "instrumental"]))
    if not score:                                      # the model writes its own then: it has to know tempo and key
        style = ", ".join([style] + ([f"{int(round(float(song['bpm'])))} BPM"] if song.get("bpm") else []) + ([song["key"]] if song.get("key") else []))
    form = re.findall(r"^% (.+)$", score, re.M) or ["intro", "verse", "chorus", "bridge", "chorus", "outro"]
    return {"style": style, "lyrics": "\n\n".join(f"[{s}]" for s in form), "abc": score, "cot": "full", "duration": round(min(360.0, float(song["seconds"])), 2),
            "steps": STEPS, "lm_seed": seed, "seed": seed, "output_format": "wav16"}


def context_for(song: dict, vram_gb: float) -> int:
    """How many tokens the program makes room for: every 1000 take 115 MB of graphics memory. They must hold the score and the whole song; with
    room for the song a second time it is worked out in one piece, otherwise in several."""
    words = len(song["style"]) + len(song["lyrics"]) + len(song["abc"]) + (0 if song["abc"] else 4500)      # measured: 0.87 tokens per letter
    codes = int(song["duration"] * CODES_PER_SECOND)
    most = 8192 if 0 < vram_gb <= 5 else 12288 if vram_gb <= 7 else CONTEXT
    want = max(words + codes + 64, min(words + 2 * codes + 64, most))
    return min(CONTEXT, -(-want // 256) * 256)


def _careful_file() -> str:
    return os.path.join(os.environ.get("AMS_YUE2_DIR", "").strip(), "careful.txt")


def careful() -> int:
    """how carefully the card of this computer has to be used (0: as usual), learned from a song that failed at first"""
    try:
        with open(_careful_file(), encoding="utf-8") as f:
            return max(0, min(2, int(f.read(4).strip() or 0)))
    except (OSError, ValueError):
        return 0


def remember(tries: int) -> None:
    try:
        with open(_careful_file(), "w", encoding="utf-8") as f:
            f.write(str(min(2, careful() + tries)))
    except OSError:
        pass


def start_with(tries: list[str], songs: list[dict], log):
    """the program for these songs. tries: why it had to be started again. An old card gets its work in smaller pieces then (Windows takes the card
    away from a program that keeps it busy for two seconds), may use the memory of the computer, and at last computes in the plain way."""
    from services import acecpp
    vram, level = acecpp.gpu_vram_gb(), careful() + len(tries)
    if level:                                          # shorter pieces of the song, too
        vram = min(vram, 4.0) or 4.0
    context = max(context_for(s, vram) for s in songs)
    env = dict(acecpp.WORK_PIECES[max(acecpp.pieces_remembered(), min(2, level))])
    if level:
        env["GGML_VK_ALLOW_SYSMEM_FALLBACK"] = "1"
    files = models()
    log(f"[{PROGRAM}] room for {context} tokens, graphics memory {vram:g} GB, small pieces: {', '.join(env) or 'no'}")
    return acemusic_cpp.program(PROGRAM, server_exe(), ["--model", files["model"], "--vae", files["vae"], "--max-seq", str(context)], log,
                                ["--no-fa"] if level > 1 else [], ("[Store] Load LM", "[NAR] Step 2/", "[Store] Load VAE"), env)


USUAL = {"music": 0.2, "window": 0.7, "audio": 0.1}


def _times_file() -> str:
    return os.path.join(os.environ.get("AMS_YUE2_DIR", "").strip(), "times.json")


def keep_times(state: dict) -> None:
    acemusic_cpp.keep_times(state, _times_file())


def progress(line: str, seconds: float, state: dict, now: float | None = None) -> tuple[str, int, int] | None:
    """What a line of the program says: (what it does, step, of how many), one bar for the whole song (see acemusic_cpp.progress)"""
    now = time.time() if now is None else now
    at = state.setdefault("at", {})
    if "shares" not in state:
        state["shares"] = acemusic_cpp.shares(_times_file(), USUAL)
    bar = lambda part, done: acemusic_cpp.whole_bar(state, part, done)  # noqa: E731
    if "[AR] Score" in line:
        return "planning the song", 0, 0
    m = re.search(r"\[AR\] Semantic (\d+)/(\d+)", line)
    if m:
        at.setdefault("music", now)
        return "writing the music", bar("music", int(m[1]) / max(1, int(m[2]))), 1000
    m = re.search(r"\[NAR\] Song \d+: \d+ frames .*?, (\d+) chunks? of", line)
    if m:
        at.setdefault("music", now)
        at["window"] = now
        state["pieces"], state["piece"] = int(m[1]), 0
        return "making the sound", bar("window", 0), 1000
    m = re.search(r"\[NAR\] Step (\d+)/(\d+)", line)
    if m:
        return "making the sound", bar("window", (state.get("piece", 0) + int(m[1]) / int(m[2])) / state.get("pieces", 1)), 1000
    if re.search(r"\[NAR\] Song \d+ chunk \d+/", line):
        state["piece"] = state.get("piece", 0) + 1
        return None
    if "[VAE] Track" in line:
        at["audio"] = now
        return "turning the music into sound", bar("audio", 0), 1000
    m = re.search(r"\[VAE\] Tiled decode: (\d+) tiles", line)
    if m:
        state["tiles"] = int(m[1])
    if "[VAE] Decoded" in line:
        state["tile"] = state.get("tile", 0) + 1
        return "turning the music into sound", bar("audio", state["tile"] / state.get("tiles", 1)), 1000
    if "[Pipeline] Done" in line:
        at["end"] = now
        return "turning the music into sound", bar("audio", 1), 1000
    return None


def make(srv, body: dict, cancelled) -> bytes:
    """one song: sent, waited for, and the sound of its result"""
    from services import acecpp
    sound = acecpp.audio_from_multipart(*srv.job("/synth", body, cancelled=cancelled))
    if sound[:4] != b"RIFF":
        raise RuntimeError("The engine sent no audio part.")
    return sound


def generate(*args, **more) -> float:
    return acemusic_cpp.generate(*args, kit=sys.modules[__name__], **more)
