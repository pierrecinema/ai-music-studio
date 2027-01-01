"""ACE Music v1 Flash on any graphics card (services/acemusic_cpp.py): the score of a remix, the request, and a whole job with a program that
only pretends to be acemusic.cpp."""
import io
import json
import os
import re
import stat
import sys
import wave

import numpy as np
import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from services import acemusic_cpp as ace  # noqa: E402

FAKE = '''#!%s
import io, json, os, sys, wave
from http.server import BaseHTTPRequestHandler, HTTPServer
a = sys.argv[1:]
here = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(here, "calls.txt"), "a") as f: f.write(json.dumps(a) + "\\n")
fail = os.path.exists(os.path.join(here, "fail")) and "--no-fa" not in a
class H(BaseHTTPRequestHandler):
    def log_message(self, *x): pass
    def out(self, data, kind="application/json"):
        self.send_response(200); self.send_header("Content-Type", kind); self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data)
    def do_GET(self):
        if self.path == "/health": return self.out(b'{"status":"ok"}')
        if "stream=0" in self.path:
            b = io.BytesIO(); w = wave.open(b, "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(48000); w.writeframes(bytes(4 * 48000)); w.close()
            s = b.getvalue(); return self.out(s[:4] + bytes([255] * 4) + s[8:40] + bytes([255] * 4) + s[44:], "audio/wav")      # a stream: no length in its head
        self.out(b'{"status":"done"}')
    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"]))
        with open(os.path.join(here, "asked.txt"), "a") as f: f.write(body.decode() + "\\n")
        if fail:
            print("vk::DeviceLostError: device lost", flush=True); os._exit(1)
        for l in ("[LM] Plan step 0", "[LM] Music step 0", "[LM] Music step 100", "[Render] Conditions: prompt 1", "[Render] Window: frames 0 to 250, last, 3 ms"): print(l, flush=True)
        self.out(b'{"id":"1"}')
HTTPServer(("127.0.0.1", int(a[a.index("--port") + 1])), H).serve_forever()
''' % sys.executable


@pytest.fixture
def program(tmp_path, monkeypatch):
    exe = tmp_path / "am-server"
    exe.write_text(FAKE)
    exe.chmod(exe.stat().st_mode | stat.S_IXUSR)
    for n in ("lm-Q5_K_M", "dit-Q5_K_M", "decoder-F32"):
        (tmp_path / f"ACE-Music-V1-Flash-{n}.gguf").write_bytes(b"x")
    monkeypatch.setenv("AMS_FLASHCPP_DIR", str(tmp_path))
    monkeypatch.setenv("AMS_FLASHCPP_MODELS", str(tmp_path))
    return tmp_path


def test_installed_needs_the_program_and_all_three_files(program):
    assert ace.installed()
    (program / "ACE-Music-V1-Flash-decoder-F32.gguf").unlink()
    assert not ace.installed()


def test_every_key_is_spelled_with_seven_letters():
    from services.transcribe import KEY_NAMES
    for name in KEY_NAMES:
        for mode in ("major", "minor"):
            k, spelled = ace.key_scale(f"{name} {mode}")
            assert sorted(spelled.values()) == list("ABCDEFG") and k.endswith("m") == (mode == "minor")
    assert ace.key_scale("D minor")[0] == "Dm" and ace.key_scale("A# minor")[0] == "Bbm" and ace.key_scale(None) is None


def _length(bar: str) -> int:
    import re
    return sum(int(n) for n in re.findall(r"(?:z|[A-Ga-g][,']*)(\d+)", bar))


def test_the_score_has_a_chord_in_every_bar_and_a_riff_in_the_drops():
    plan = {"key": "D minor", "bpm": 126, "plan": [{"part": "intro", "at": 0, "bars": 4}, {"part": "drop", "at": 4, "bars": 8}, {"part": "outro", "at": 12, "bars": 4}]}
    chords = [(10, (10, 2, 5)), (0, (0, 4, 7)), (2, (2, 5, 9)), (2, (2, 5, 9))] * 4
    for seed in range(12):
        text = ace.score(plan, chords, seed, 2)
        lines = text.split("\n")
        sung = [b for i, line in enumerate(lines) if line == "V: Vocal" for b in lines[i + 1].strip("|").split("|")]
        played = [b for i, line in enumerate(lines) if line == "V: Ins" for b in lines[i + 1].strip("|").split("|")]
        assert len(sung) == len(played) == 18 and sung[:3] == ['"A#"z16', '"C"z16', '"Dm"z16']
        assert all(_length(b) == 16 for b in played), played
        assert played[:4] == ["z16"] * 4 and all(b != "z16" for b in played[4:12]) and played[12:] == ["z16"] * 6
    assert len({ace.score(plan, chords, s) for s in range(12)}) > 1               # another seed, another riff


def test_the_chords_of_the_sketch_are_found_again():
    pytest.importorskip("librosa")
    from services import club_arrange as ca
    loop = [(10, (10, 2, 5)), (0, (0, 4, 7)), (2, (2, 5, 9)), (7, (7, 10, 2))]
    bar = 240 / 126
    x = ca.chord_sketch(loop, 22050, bar, [{"part": "verse", "at": 0, "bars": 8}])
    assert ace.heard_chords(x, 22050, bar, 8, "D minor") == loop * 2


def test_request():
    r = ace.build_request({"caption": "pop", "lyrics": "[verse]\nhello", "seconds": 60, "bpm": 99.6, "key": "A minor", "time_signature": "4", "language": "en"}, 5)
    assert r["bpm"] == 100 and r["keyscale"] == "A minor" and r["timesignature"] == "4/4" and r["language"] == "en" and r["seed"] == r["lm_seed"] == 5 and r["output_format"] == "wav16"
    q = ace.build_request({"caption": "techno", "lyrics": "x", "instrumental": True, "seconds": 30, "score": "X:1"}, 5)
    assert q["lyrics"] == "" and "without any singing" in q["caption"] and q["score"] == "X:1" and "language" not in q and "bpm" not in q


def test_the_bar_goes_on_while_the_music_is_turned_into_sound(program):
    """a song of 3:34 whose music ends early: 10 windows instead of 11. It stood at 91 % for minutes with "one minute left"."""
    def run():
        state, seen, t = {}, [], 0.0
        for step in range(0, 5100, 100):
            t += 10; seen.append((t, *ace.progress(f"[LM] Music step {step}", 220, state, t)))
        seen.append((t, *ace.progress("[Render] Conditions: prompt 121 tokens", 220, state, t)))
        for w in range(10):
            t += 40; seen.append((t, *ace.progress(f"[Render] Window: frames {w * 512} to {w * 512 + 768}{', last' if w == 9 else ''}, 40 ms", 220, state, t)))
        for w in range(10):
            t += 45; seen.append((t, *ace.progress("[Render] Audio: frames 0 to 768, 3 ms", 220, state, t)))
        ace.keep_times(state)
        return seen
    first, second = run(), run()
    for seen in (first, second):
        bars = [b for _, _, b, _ in seen]
        assert bars == sorted(bars) and bars[-1] == 1000
        sound = [b for _, what, b, _ in seen if what == "turning the music into sound"]
        assert len(sound) == 11 and len(set(sound)) == 11            # a step for every piece
    whole = second[-1][0]                                            # the second song knows the times of the first one
    left = [(t / (b / 1000) * (1 - b / 1000), whole - t) for t, _, b, _ in second if b > 200]
    assert max(abs(said - real) for said, real in left) < 0.15 * whole


def test_two_takes_with_a_score_of_their_own(program, tmp_path):
    steps, stages, done = [], [], []
    outs = [str(tmp_path / f"{i}.wav") for i in (1, 2)]
    secs = ace.generate({"caption": "a", "instrumental": True, "seconds": 10, "seed": 1, "score": lambda s: f"score {s}"}, outs[0], more=[{"seed": 2, "out": outs[1]}],
                        on_stage=lambda a, b: stages.append(b), on_step=lambda *a: steps.append(a), on_done=lambda *a: done.append(a), log=lambda text: None)
    asked = [json.loads(line) for line in (program / "asked.txt").read_text().splitlines()]
    assert [(r["seed"], r["score"]) for r in asked] == [(1, "score 1"), (2, "score 2")]
    assert secs == 1 and done == [(0, 1.0), (1, 1.0)] and wave.open(outs[1]).getnframes() == 48000
    assert len((program / "calls.txt").read_text().splitlines()) == 1               # one program for both
    assert (140, 1000) in steps and (700, 1000) in steps and "Song 1 of 2: writing the music" in stages


def test_a_lost_card_is_tried_again_in_another_way_and_then_said(program, tmp_path):
    (program / "fail").write_text("")
    ace.generate({"caption": "a", "instrumental": True, "seconds": 10}, str(tmp_path / "o.wav"), log=lambda text: None)
    calls = [json.loads(line) for line in (program / "calls.txt").read_text().splitlines()]
    assert len(calls) == 2 and "--no-fa" in calls[1] and "--low-vram" in calls[0]
    with pytest.raises(RuntimeError, match="Stopped."):
        ace.generate({"caption": "a", "instrumental": True, "seconds": 10}, str(tmp_path / "o.wav"), log=lambda text: None, cancelled=lambda: True)


def test_a_remix_job_gives_the_model_the_chords_and_puts_the_vocals_on_it(program, tmp_path, monkeypatch):
    from api.routes import music_gen as mg
    from services import beats, club_remix
    song = tmp_path / "song.wav"
    song.write_bytes(b"x")
    seen = {}
    monkeypatch.setattr(beats, "ensure", lambda **k: None)
    monkeypatch.setattr(club_remix, "prepare", lambda *a, **k: (seen.update(k), {
        "mode": "keep", "bpm": 126, "tempo": 126.0, "bars": 8, "seconds": 15.2, "key": "D minor", "heard": str(song), "lyrics": "", "warnings": [], "files": [], "freedom": 2})[1])
    monkeypatch.setattr(ace, "remix_score", lambda plan, seed, extra: f"chords {plan['key']} {seed}")
    monkeypatch.setattr(club_remix, "finish", lambda wav, plan, report=None: seen.update(finished=True) or {})
    monkeypatch.setattr(mg, "_finalize", lambda wav, req, w: wav)
    monkeypatch.setattr(mg, "_keep", lambda *a: {"audio_file": a[0], "title": "x"})
    req = mg.GenerateMusicRequest(engine="ace-music-cpp", prompt="Tech House", source_track=str(song), source_task="cover", remix_vocals="keep", seed=7, randomize_seed=False)
    mg._jobs["f1"] = {"id": "f1", "status": "queued", "warnings": []}
    mg._run_engine_job("f1", req)
    job = mg._jobs["f1"]
    assert job["status"] == "done", job.get("error")
    asked = json.loads((program / "asked.txt").read_text())
    assert seen["freedom"] == 2 and seen["finished"] and job["engine"] == "ace-music-cpp"
    assert asked["score"] == "chords D minor 7" and asked["bpm"] == 126 and asked["keyscale"] == "D minor" and asked["lyrics"] == ""
    assert "tech house" in asked["caption"].lower() and asked["duration"] > 15.2
    req.remix_vocals = "sing"
    mg._run_engine_job("f1", req)
    assert job["status"] == "error" and "cannot sing" in job["error"]


def test_the_list_of_models_says_whether_it_is_there(program, monkeypatch):
    from services import capabilities, music_engines as me
    m = capabilities.get_report()["machine"]
    card = lambda: next(d for d in me.catalog(capabilities.detect_machine() if hasattr(capabilities, "detect_machine") else m) if d["id"] == "ace-music-cpp")  # noqa: E731
    assert card()["installed"] is True
    monkeypatch.delenv("AMS_FLASHCPP_DIR")
    assert card()["installed"] is False and card()["usable"] is False and "Not installed yet" in card()["reason"]


def test_every_language_of_the_page_reaches_the_program_as_a_code():
    page = open(os.path.join(os.path.dirname(__file__), "..", "..", "desktop", "src", "renderer", "src", "components", "create", "params.ts"), encoding="utf-8").read()
    names = re.findall(r"'(\w+)'", page.split("export const LANGUAGES = [")[1].split("]")[0])
    assert len(names) >= 14
    for n in names:
        assert re.fullmatch("[a-z]{2}", ace.build_request({"caption": "pop", "lyrics": "la", "seconds": 60, "language": n}, 1)["language"]), n
    for n in (None, "", "auto", "unknown", "Klingon"):
        assert "language" not in ace.build_request({"caption": "pop", "lyrics": "la", "seconds": 60, "language": n}, 1)
