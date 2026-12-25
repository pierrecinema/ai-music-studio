"""Find the best setting for a trained voice (My Voice), once after its training: how strongly the training works on SUNG songs.

At full strength the training makes some voices hoarse in singing (a deep voice, 24.12.2026: harmonic part 0.50 instead of 0.58),
others hardly, and those are then more like their owner (a woman's voice the same day). So it is measured for every voice:
two sung examples of built-in voices are turned into the voice with each strength, services/voicelike.py measures how much each
sounds like the recording and how clean it is, and the most alike of the clean ones is kept in voice.json:
  "fit": {"strength": 0.5 | 1.0, "like": 0..100, "tries": [[strength, likeness, harmonic part], ...]}
It runs in the background and gives the voice exchange free between two examples: songs and tests do not wait for all of it.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from services import singer_env

STRENGTHS = (0.5, 1.0)      # the first one is what a voice without a measurement gets (revoice.SUNG_TRAINING)
VERSION = 3                 # 3: high singing an octave lower where there is room (since 1.0.188); 2: two different singers (1.0.187)
CLEAN = 0.9                 # a strength is not taken when less than this part of the first one's clean tone is left
SAME = 0.01                 # likeness that close counts as the same (two runs of one example differed by 0.01 to 0.03)
CLIPS, SECONDS, STEPS = 2, 10.0, 15


def choose(tries: list[list[float]]) -> list[float]:
    """The [strength, likeness, harmonic part] to use: the most alike of those that are clean enough. Within SAME the stronger one:
    a second, finer model preferred it every time where this one saw hardly a difference."""
    best = tries[0]
    for t in tries[1:]:
        if t[2] >= CLEAN * tries[0][2] and t[1] >= best[1] - SAME:
            best = t
    return best


def _examples(gender: str) -> list[str]:
    from services import soulx
    demos = [v for v in soulx.voices() if not v.get("own") and v.get("demo")]
    people = {}
    for v in [v for v in demos if v.get("gender") == gender] or demos:
        people.setdefault(v["id"].partition("-")[0], v["demo"])              # f1-clear, f1-power ... are one singer
    return list(people.values())[:CLIPS]


def _speech(folder: Path, info: dict, out: str) -> None:
    """what the person said (not sang), at most 40 seconds"""
    import soundfile as sf
    f, sung = folder / "train.wav", float(info.get("train_sung") or 0)
    if not f.is_file():
        f, sung = folder / "prompt.wav", float(info.get("sung_seconds") or 0)
    x, sr = sf.read(str(f), dtype="float32", always_2d=True)
    talk = x[int(sung * sr):]
    sf.write(out, (talk if len(talk) > 4 * sr else x)[: 40 * sr], sr)


def _measure(person: str, files: list[str]) -> list[list[float]]:
    d = os.environ["AMS_SEEDVC_DIR"]
    singer_env.repair()
    r = subprocess.run([os.environ["AMS_SINGER_PYTHON"], str(Path(__file__).with_name("voicelike.py")), os.path.join(d, "repo"),
                        os.path.join(d, "models"), person, *files], stdin=subprocess.DEVNULL, capture_output=True, text=True, encoding="utf-8",
                       errors="replace", timeout=300, env={**os.environ, "PYTHONUTF8": "1", "HF_HUB_OFFLINE": "1"})
    for line in reversed(r.stdout.splitlines()):
        try:
            v = json.loads(line)
        except ValueError:
            continue
        if isinstance(v, list) and len(v) == len(files):
            return v
        if isinstance(v, dict) and v.get("error"):
            raise RuntimeError(v["error"])
    raise RuntimeError(f"The likeness could not be measured (exit code {r.returncode}): {r.stderr[-300:]}")


def fit(voice: str, report, cancelled, busy=lambda: False) -> dict:
    """Measure and store the best setting of a trained voice; returns the "fit" of its voice.json. While `busy()` (a song is made)
    it stops at once and makes the interrupted example again afterwards."""
    import soundfile as sf
    from services import myvoice, revoice, voicetrain
    d = myvoice.voice_dir(voice)
    if d is None or not voicetrain.trained_file(str(d / "prompt.wav")):
        raise RuntimeError("Train the voice first.")
    stamp = (d / voicetrain.FILE).stat().st_mtime_ns
    demos = _examples(revoice.voice_gender(voice))
    if not demos:
        raise RuntimeError("There is no example voice to turn.")
    with tempfile.TemporaryDirectory(prefix="ams-fit-") as tmp:
        person = os.path.join(tmp, "person.wav")
        _speech(d, revoice.voice_info(voice), person)
        made, total = [], len(demos) * len(STRENGTHS)
        for n, demo in enumerate(demos):
            src = os.path.join(tmp, f"src{n}.wav")
            x, sr = sf.read(demo, dtype="float32", always_2d=True)
            a, b = revoice.pick_excerpt(x, sr, SECONDS)
            sf.write(src, x[a:b], sr)
            new = revoice.song_fit(voice, x[a:b], sr)                    # at the height of a new song: high singing is never very alike
            shift = new[1] if new else revoice.auto_shift(src, voice)
            for s in STRENGTHS:
                i, out = len(made), os.path.join(tmp, f"o{n}-{s}.wav")
                while True:
                    while busy() and not cancelled():
                        report(i / (total + 1), "Waiting until the song is finished")
                        time.sleep(2)
                    if cancelled():
                        raise RuntimeError("Cancelled")
                    report(i / (total + 1), "Finding the best setting for this voice")
                    try:
                        revoice.converter.convert(src, str(d / "prompt.wav"), out, STEPS, False,
                                                  lambda t, f=None, i=i: report((i + (f or 0)) / (total + 1), "Finding the best setting for this voice"),
                                                  lambda: cancelled() or busy(), shift, s)
                        break
                    except RuntimeError as e:
                        if str(e) != "Cancelled" or cancelled():
                            raise
                made.append((s, out))
        report(total / (total + 1), "Finding the best setting for this voice")
        got = _measure(person, [f for _, f in made])
    tries = []
    for s in STRENGTHS:
        v = [g for (m, _), g in zip(made, got) if m == s]
        tries.append([s, round(sum(g[0] for g in v) / len(v), 3), round(sum(g[1] for g in v) / len(v), 3)])
    best = choose(tries)
    print(f"[voice fit] strength, likeness, clean tone: {tries} -> {best[0]}", file=sys.stderr, flush=True)
    try:
        if (d / voicetrain.FILE).stat().st_mtime_ns != stamp:
            raise RuntimeError("Cancelled")              # trained again in the meantime
    except OSError:
        raise RuntimeError("Cancelled") from None        # deleted in the meantime
    result = {"strength": best[0], "like": max(0, min(100, round(best[1] * 100))), "tries": tries, "v": VERSION}
    myvoice.set_fit(voice, result)
    return result
