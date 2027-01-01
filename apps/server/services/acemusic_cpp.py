"""ACE Music v1 Flash without its own app and without an NVIDIA card: acemusic.cpp (MIT, Vulkan or the processor), as acecpp.py runs
ACE-Step. The program comes from this project's workflow acemusic-cpp.yml, the model files from Hugging Face.

Songs are made from the style and the lyrics. A remix gives the model a score: the chords of the song (or new ones), and a short riff of
the app's own in the drops. The singing of the song joins it in club_remix.finish, as with ACE-Step."""
from __future__ import annotations

import json
import os
import random
import re
import sys
import time

ENGINE_ID = "ace-music-cpp"
NAME, PROGRAM = "ACE Music v1 Flash", "acemusic.cpp"
PARTS = {"lm": r"ACE-Music-V1-Flash-lm-Q.*\.gguf$", "dit": r"ACE-Music-V1-Flash-dit-Q.*\.gguf$", "decoder": r"ACE-Music-V1-Flash-decoder-F32\.gguf$"}
NOT_INSTALLED = "ACE Music v1 Flash is not installed. Open Settings → AI Engines, tick it and press Install selected."
TOKENS_PER_SECOND = 25
WINDOW, HOP = 768, 512                   # frames the second model makes at once, 25 per second
TRIES = 2


def server_exe() -> str | None:
    folder = os.environ.get("AMS_FLASHCPP_DIR", "").strip()
    path = os.path.join(folder, "am-server.exe" if sys.platform == "win32" else "am-server")
    return path if folder and os.path.isfile(path) else None


def models() -> dict[str, str]:
    """part → file, of those that are there (the smallest when there are several)"""
    folder = os.environ.get("AMS_FLASHCPP_MODELS", "").strip()
    try:
        names = os.listdir(folder) if folder else []
    except OSError:
        return {}
    out = {}
    for part, pattern in PARTS.items():
        found = [os.path.join(folder, n) for n in names if re.match(pattern, n, re.I)]
        if found:
            out[part] = min(found, key=os.path.getsize)
    return out


def installed() -> bool:
    return bool(server_exe()) and len(models()) == len(PARTS)


# ── the score of a remix ──────────────────────────────────────────────────────

LETTERS = "CDEFGAB"
NATURAL = (0, 2, 4, 5, 7, 9, 11)
SECTION = {"intro": "intro", "verse": "verse", "build": "pre-chorus", "drop": "chorus", "break": "bridge", "outro": "outro"}
# riffs of two bars for the drops: (start, length, step) in sixteenths; step: which note of the chord (0 1 2, 3 = the lowest an octave up,
# a half = the note of the key above it)
RIFFS = (
    ((0, 3, 0), (3, 3, 2), (6, 2, 1), (10, 2, 0), (12, 4, 2), (16, 3, 3), (19, 3, 2), (22, 2, 1), (26, 4, 0)),
    ((2, 2, 2), (4, 2, 2), (8, 2, 3), (10, 4, 2), (18, 2, 2), (20, 2, 2), (24, 2, 1), (26, 2, 0.5), (28, 4, 0)),
    ((0, 2, 0), (2, 2, 0), (6, 2, 2), (8, 2, 1), (14, 2, 0), (16, 2, 0), (18, 2, 0), (22, 2, 3), (24, 2, 2), (30, 2, 1)),
    ((3, 1, 2), (6, 2, 2), (11, 1, 1), (14, 2, 0), (19, 1, 2), (22, 2, 2), (25, 3, 3), (28, 2, 1.5)),
    ((0, 6, 2), (6, 2, 1), (8, 6, 0), (16, 6, 3), (22, 2, 2), (24, 6, 1)),
)


def key_scale(key: str | None) -> tuple[str, dict[int, str]] | None:
    """("Dm", pitch class → letter) with the fewest sharps or flats. None: the key is not known"""
    from services.transcribe import KEY_NAMES
    name, _, mode = (key or "").partition(" ")
    if name not in KEY_NAMES or mode not in ("major", "minor"):
        return None
    root = KEY_NAMES.index(name)
    major = (root + (3 if mode == "minor" else 0)) % 12
    fifths = (major * 7 + 5) % 12 - 5                    # -5 .. 6: how many sharps the key has (below 0: flats)
    sharp = {"FCGDAEB"[i] for i in range(max(0, fifths))}
    flat = {"BEADGCF"[i] for i in range(max(0, -fifths))}
    spelled = {(NATURAL[i] + (c in sharp) - (c in flat)) % 12: c for i, c in enumerate(LETTERS)}
    tonic = spelled[root]
    return tonic + ("#" if tonic in sharp else "b" if tonic in flat else "") + ("m" if mode == "minor" else ""), spelled


def chord_name(root: int, tones: tuple[int, ...]) -> str:
    from services.transcribe import KEY_NAMES
    return KEY_NAMES[root] + ("m" if (root + 3) % 12 in tones else "")


def heard_chords(x, sr: int, bar: float, bars: int, key: str) -> list[tuple[int, tuple[int, int, int]]]:
    """The chord of every bar of `x`: of the usual ones of the key the one that is heard most"""
    import librosa
    import numpy as np
    from services.club_arrange import LOOPS, TRIADS
    from services.transcribe import KEY_NAMES
    name, _, mode = key.partition(" ")
    root = KEY_NAMES.index(name)
    usual = sorted({c for loop in LOOPS[mode] for c in loop.split()})
    chords = [tuple((root + n) % 12 for n in TRIADS[c]) for c in usual]
    y = librosa.resample(x.mean(1).astype(np.float32), orig_sr=sr, target_sr=22050)
    chroma = librosa.feature.chroma_cqt(y=y, sr=22050, hop_length=1024, fmin=librosa.midi_to_hz(36), n_octaves=5)
    out, last = [], chords[usual.index("i" if mode == "minor" else "I")]
    for b in range(bars):
        c = chroma[:, int(b * bar * 22050 / 1024):max(int(b * bar * 22050 / 1024) + 1, int((b + 1) * bar * 22050 / 1024))]
        c = c.mean(1) if c.size else np.zeros(12)
        if c.sum() > 0:                                                  # the lowest note of a chord counts a little more
            last = max(chords, key=lambda t: float(c[list(t)].sum() + 0.3 * c[t[0]]))
        out.append(last)
    return [(t[0], t) for t in out]


def _note(midi: int, spelled: dict[int, str]) -> str:
    letter = spelled[midi % 12]
    octave = (midi + (1 if letter == "C" and midi % 12 == 11 else -1 if letter == "B" and midi % 12 == 0 else 0)) // 12      # B sharp, C flat
    return letter + "," * (5 - octave) if octave <= 5 else letter.lower() + "'" * (octave - 6)


def _riff_bar(riff, half: int, tones: tuple[int, int, int], spelled: dict[int, str]) -> str:
    """One bar of the riff over its chord: one note at a time, its chord from the E above middle C up"""
    scale = sorted(spelled)
    notes = sorted(m for t in tones for m in range(64, 76) if m % 12 == t)
    out, at = "", 0
    for start, length, step in riff:
        if start // 16 != half:
            continue
        start, length = start % 16, min(length, 16 - start % 16)
        m = notes[int(step) % 3] + (12 if step >= 3 else 0)
        if step % 1:                                                     # the next note of the key
            m += next(d for d in range(1, 4) if (m + d) % 12 in scale)
        if start > at:
            out += f"z{start - at}"
        out += f"{_note(m, spelled)}{length}"
        at = start + length
    return out + (f"z{16 - at}" if at < 16 else "")


def score(plan: dict, chords: list, seed: int | None, extra: int = 0) -> str:
    """The remix as a score (ABC) for the model: its form, a chord in every bar, a riff in the drops, and nothing sung"""
    k, spelled = key_scale(plan["key"])
    riff = random.Random(seed or 0).choice(RIFFS)
    out = ["X:1", "T:", "M:4/4", "L:1/16", f"Q:1/4={plan['bpm']}", 'V: Vocal clef=treble name="Vocal Melody" snm="Vocal"',
           'V: Ins clef=treble name="Ins Melody" snm="Inst."', f"K:{k}"]
    parts = [dict(s) for s in plan["plan"]]
    parts[-1]["bars"] += extra
    for s in parts:
        out.append("% " + SECTION[s["part"]])
        for a in range(s["at"], s["at"] + s["bars"], 4):
            bars = range(a, min(a + 4, s["at"] + s["bars"]))
            row = [chords[min(b, len(chords) - 1)] for b in bars]
            out += ["V: Vocal", "|".join(f'"{chord_name(*c)}"z16' for c in row) + "|", "V: Ins",
                    "|".join(_riff_bar(riff, b % 2, c[1], spelled) if s["part"] == "drop" or (s["part"] in ("verse", "build") and b % 4 > 1) else "z16"
                             for b, c in zip(bars, row)) + "|"]
    return "\n".join(out) + "\n"


def remix_score(plan: dict, seed: int | None, extra: int = 0) -> str:
    """"" when the key of the song is not known: the model then chooses the harmony itself"""
    import soundfile as sf
    if not key_scale(plan.get("key")):
        return ""
    x, sr = sf.read(plan["heard"], dtype="float32", always_2d=True)
    return score(plan, heard_chords(x, sr, 240 / plan["tempo"], plan["bars"], plan["key"]), seed, extra)


# ── the program ───────────────────────────────────────────────────────────────

def build_request(song: dict, seed: int | None) -> dict:
    """our song → the request of acemusic.cpp"""
    seed = int(seed if seed is not None else random.randint(0, 2**31 - 1))
    lyrics = "" if song.get("instrumental") else (song.get("lyrics") or "").strip()
    caption = (song.get("caption") or "").strip()
    if not lyrics and "without any singing" not in caption:
        caption = "Instrumental track without any singing. " + caption
    r: dict = {"caption": caption, "lyrics": lyrics, "duration": round(float(song["seconds"]), 2), "use_cot_caption": False,
               "lm_seed": seed, "seed": seed, "output_format": "wav16"}
    if song.get("bpm"):
        r["bpm"] = int(round(float(song["bpm"])))
    if song.get("key"):
        r["keyscale"] = song["key"]
    if song.get("time_signature"):
        t = str(song["time_signature"])
        r["timesignature"] = t if "/" in t else t + "/4" if t != "6" else "6/8"
    from services.music_engines import LANG_CODES
    lang = (song.get("language") or "").strip().lower()
    lang = LANG_CODES.get(lang, lang if len(lang) == 2 else "")        # the page sends "English", the program takes only "en" and stops at anything else
    if lyrics and lang:
        r["language"] = lang
    if song.get("score"):
        r["score"] = song["score"]
    return r


# How long the three parts of the work take, as shares of the whole: writing the codes, making the windows, turning them into sound.
# A guess for the first song; then the times of the last song on this computer (times.json next to the program).
PARTS_OF_WORK = ("music", "window", "audio")
USUAL = {"music": 0.35, "window": 0.35, "audio": 0.3}


def _times_file() -> str:
    return os.path.join(os.environ.get("AMS_FLASHCPP_DIR", "").strip(), "times.json")


def shares(path: str | None = None, usual: dict[str, float] = USUAL) -> dict[str, float]:
    try:
        with open(path or _times_file(), encoding="utf-8") as f:
            t = {k: float(v) for k, v in json.load(f).items() if k in usual}
        whole = sum(t.values())
        return {k: t[k] / whole for k in usual} if len(t) == len(usual) and whole > 0 and min(t.values()) > 0 else dict(usual)
    except (OSError, ValueError, TypeError, AttributeError):
        return dict(usual)


def keep_times(state: dict, path: str | None = None) -> None:
    """the times of a finished song, for the bar of the next one"""
    at = state.get("at", {})
    if not all(k in at for k in ("music", "window", "audio", "end")):
        return
    try:
        with open(path or _times_file(), "w", encoding="utf-8") as f:
            json.dump({"music": at["window"] - at["music"], "window": at["audio"] - at["window"], "audio": at["end"] - at["audio"]}, f)
    except OSError:
        pass


def whole_bar(state: dict, part: str, done: float) -> int:
    """how far the whole song is, in thousandths, when `done` (0..1) of this part of the work is"""
    share = state["shares"]
    before = sum(share[p] for p in PARTS_OF_WORK[:PARTS_OF_WORK.index(part)])
    state["bar"] = max(state.get("bar", 0), round(1000 * (before + share[part] * max(0.0, min(1.0, done)))))
    return state["bar"]


def progress(line: str, seconds: float, state: dict, now: float | None = None) -> tuple[str, int, int] | None:
    """What a line of the program says: (what it does, step, of how many). One bar for the whole song, in thousandths:
    it goes on while the finished music is turned into sound, which can take a third of the time."""
    now = time.time() if now is None else now
    at = state.setdefault("at", {})
    if "shares" not in state:
        state["shares"] = shares()
    bar = lambda part, done: whole_bar(state, part, done)  # noqa: E731

    if "[LM] Plan" in line and not state.get("music"):
        return "planning the song", 0, 0
    m = re.search(r"\[LM\] Music step (\d+)", line)
    if m:
        at.setdefault("music", now)
        return "writing the music", bar("music", int(m.group(1)) / max(1.0, seconds * TOKENS_PER_SECOND)), 1000
    if "[Render] Conditions" in line or "[Render] Window" in line:
        at.setdefault("window", now)
        if "Window" in line:
            state["window"] = state.get("window", 0) + 1
            if ", last" in line:                                        # the model may end the song before its time is up
                state["windows"] = state["window"]
                at.setdefault("audio", now)
        of = state.get("windows") or max(1, 1 + -(-max(0, int(seconds * 25) - WINDOW) // HOP))
        return ("turning the music into sound" if state.get("windows") else "making the sound"), bar("window", state.get("window", 0) / of), 1000
    if "[Render] Audio" in line:
        state["audio"] = state.get("audio", 0) + 1
        of = state.get("windows") or max(state.get("window", 1), 1)
        if state["audio"] >= of:
            at["end"] = now
        return "turning the music into sound", bar("audio", state["audio"] / of) if state.get("windows") else state.get("bar", 0), 1000
    return None


def program(name: str, exe: str | None, command: list[str], log, extra: list[str], notes: tuple[str, ...], env: dict[str, str] | None = None):
    """The engine program for the length of a job. `notes`: lines after which the graphics memory is worth a line in the log"""
    from services import acecpp

    class Program(acecpp.Server):
        on_line = None

        def command(self) -> list[str]:
            cmd = [self.exe, *command, "--host", "127.0.0.1", "--port", str(self.port)]
            device = os.environ.get("AMS_ACECPP_DEVICE", "").strip()
            return cmd + (["--device", device] if device and "--device" not in extra else []) + extra

        def _read(self) -> None:
            try:
                for raw in self.proc.stdout:  # type: ignore[union-attr]
                    line = raw.decode("utf-8", "replace").rstrip()
                    if not line:
                        continue
                    self.lines.append(line)
                    del self.lines[:-60]
                    if "Graph:" not in line:
                        self.log(f"[{name}] {line[:300]}")
                    if self.on_line:
                        self.on_line(line)
                    if any(n in line for n in notes):
                        self._note_memory()
            except Exception:  # noqa: BLE001
                pass
    return Program("", log=log, exe=exe, env=env)


def start_with(tries: list[str], songs: list[dict], log):
    """the program for these songs. tries: why it had to be started again, if it had to"""
    files = models()
    extra = ["--no-fa"] if tries else []               # some older cards fail in this fast way of computing
    return program(PROGRAM, server_exe(), ["--lm", files["lm"], "--dit", files["dit"], "--decoder", files["decoder"], "--low-vram"], log, extra, ("[DiT] Loaded", "[LM] Loaded"))


def generate(song: dict, wav_path: str, on_stage=None, on_step=None, on_proc=None, log=print, on_warning=None, more: list[dict] | None = None,
             on_done=None, cancelled=None, free_card: bool = False, kit=None, **_) -> float:
    """Make the song and every take in `more`; on_done(index, seconds) after each. Same use as acecpp.generate. kit: the module of the
    engine (this one, or yue2_cpp, which works the same way with a program of its own)."""
    from services import acecpp
    kit = kit or sys.modules[__name__]
    if not kit.installed():
        raise RuntimeError(kit.NOT_INSTALLED)
    stage = on_stage or (lambda *_: None)
    takes = [{"seed": song.get("seed"), "out": wav_path}] + list(more or [])
    seconds, srv, tries, secs = float(song["seconds"]), None, [], 0.0

    def line_seen(text: str, state: dict, prefix: str) -> None:
        now = kit.progress(text, seconds, state)
        if not now:
            return
        what, step, of = now
        state["music"] = state.get("music") or what != "planning the song"
        stage("render" if what != "planning the song" else "plan", prefix + what)
        if of and on_step:
            on_step(min(step, of), of)
    try:
        bodies = [kit.build_request(song if not callable(song.get("score")) else {**song, "score": song["score"](take.get("seed"))}, take.get("seed")) for take in takes]
        for i, take in enumerate(takes):
            prefix = f"Song {i + 1} of {len(takes)}: " if len(takes) > 1 else ""
            for attempt in range(1, kit.TRIES + 1):
                try:
                    if srv is None or not srv.alive():
                        stage("load", prefix + f"starting {kit.NAME}")
                        srv = kit.start_with(tries, bodies, log)
                        proc = srv.start()
                        if on_proc:
                            on_proc(proc)
                    state: dict = {}
                    srv.on_line = lambda text, s=state, p=prefix: line_seen(text, s, p)
                    sound = kit.make(srv, bodies[i], cancelled)
                    kit.keep_times(state)
                    if tries and hasattr(kit, "remember"):
                        kit.remember(len(tries))
                        tries = []
                    break
                except RuntimeError as e:
                    text = str(e)
                    if text == "Stopped.":
                        raise
                    if cancelled and cancelled():
                        raise RuntimeError("Stopped.") from None
                    lost = any(w in text.lower() for w in acecpp.GPU_LOST_WORDS)
                    if srv:
                        srv.stop()
                    srv = None
                    if not lost or attempt == kit.TRIES:
                        raise RuntimeError((acecpp.explain(text) or f"{kit.NAME} could not make the song.") + " " + text) from None
                    tries.append(text)
                    log(f"[{kit.PROGRAM}] the graphics card failed, once more: " + text)
            with open(take["out"], "wb") as f:
                f.write(sound)
            import soundfile as sf
            secs = sf.info(take["out"]).duration
            if free_card and srv:
                srv.stop()
                srv = None
            if on_done:
                on_done(i, secs)
        return secs
    finally:
        if srv:
            srv.stop()


def whole_wav(sound: bytes) -> bytes:
    """The program sends the file while it makes it, so its head cannot know the length: it is written in here"""
    at = sound.find(b"data", 12)
    if at < 0:
        raise RuntimeError("The engine sent no audio part.")
    size = len(sound) - at - 8
    return sound[:4] + (len(sound) - 8).to_bytes(4, "little") + sound[8:at + 4] + size.to_bytes(4, "little") + sound[at + 8:]


def make(srv, body: dict, cancelled) -> bytes:
    """one song: sent, waited for, and its sound fetched (it is the stream of the job, not its result)"""
    job = str(srv.post_json("/synth", body)["id"])
    while True:
        if cancelled and cancelled():
            try:
                srv.post_json(f"/job?id={job}&cancel=1", {}, timeout=5)
            except Exception:  # noqa: BLE001
                pass
            raise RuntimeError("Stopped.")
        if not srv.alive():
            raise RuntimeError("The engine program stopped: " + srv.tail())
        status = srv.get_json(f"/job?id={job}").get("status")
        if status == "done":
            break
        if status in ("failed", "cancelled"):
            raise RuntimeError("Stopped." if status == "cancelled" else "The engine failed: " + srv.tail())
        time.sleep(0.5)
    import urllib.request
    with srv._open(urllib.request.Request(f"{srv.base}/job?id={job}&stream=0"), 600) as r:
        sound = r.read()
    if sound[:4] != b"RIFF":
        raise RuntimeError("The engine sent no audio part: " + json.dumps(body)[:200])
    return whole_wav(sound)
