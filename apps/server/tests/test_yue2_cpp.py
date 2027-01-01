"""YuE2 for remixes (services/yue2_cpp.py): the request, the memory it asks for, the bar, and whole jobs with a program that only pretends to
be yue2.cpp. And the vocals mixed under its band (services/club_remix.py)."""
import json
import os
import stat
import sys

import numpy as np
import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from services import yue2_cpp as yue  # noqa: E402

FAKE = '''#!%s
import io, json, os, sys, wave
from http.server import BaseHTTPRequestHandler, HTTPServer
a = sys.argv[1:]
here = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(here, "calls.txt"), "a") as f: f.write(json.dumps({"args": a, "env": {k: v for k, v in os.environ.items() if k.startswith("GGML_VK")}}) + "\\n")
fail = os.path.exists(os.path.join(here, "fail")) and "--no-fa" not in a
LINES = """[AR] Semantic 0/1620
[AR] Semantic 1000/1620
[NAR] Song 0: 1617 frames (64.7 s), prefix 908, 2 chunks of 1000, 1 variation
[NAR] Step 1/2, 100 ms
[NAR] Step 2/2, 100 ms
[NAR] Song 0 chunk 1/2: 1000 frames, cache 919 rows, 0 forwarded, 1.2 s
[NAR] Step 1/2, 100 ms
[NAR] Step 2/2, 100 ms
[NAR] Song 0 chunk 2/2: 617 frames, cache 919 rows, 9 forwarded, 1.2 s
[VAE] Track 1/1: song 0 variation 0
[VAE] Tiled decode: 2 tiles (core=512, halo=16)
[VAE] Decoded: T_latent=10 -> T_audio=19136 (0.40s @ 48kHz), 727 ms
[VAE] Decoded: T_latent=10 -> T_audio=19136 (0.40s @ 48kHz), 727 ms
[Pipeline] Done: 1 tracks, 64.7 s of audio in 19.4 s (0.0x realtime)""".split("\\n")
class H(BaseHTTPRequestHandler):
    def log_message(self, *x): pass
    def out(self, data, kind="application/json"):
        self.send_response(200); self.send_header("Content-Type", kind); self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data)
    def do_GET(self):
        if self.path == "/health": return self.out(b'{"status":"ok"}')
        if "result=1" in self.path:
            b = io.BytesIO(); w = wave.open(b, "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(48000); w.writeframes(bytes(range(256)) * 750); w.close()
            return self.out(b"--yue2-batch-boundary\\r\\nContent-Type: application/json\\r\\n\\r\\n{}\\r\\n--yue2-batch-boundary\\r\\nContent-Type: audio/wav\\r\\n\\r\\n" + b.getvalue() + b"\\r\\n--yue2-batch-boundary--\\r\\n", "multipart/mixed; boundary=yue2-batch-boundary")
        self.out(b'{"status":"done"}')
    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"]))
        with open(os.path.join(here, "asked.txt"), "a") as f: f.write(body.decode() + "\\n")
        if fail:
            print("vk::DeviceLostError: device lost", flush=True); os._exit(1)
        for l in LINES: print(l, flush=True)
        self.out(b'{"id":"1"}')
HTTPServer(("127.0.0.1", int(a[a.index("--port") + 1])), H).serve_forever()
''' % sys.executable


@pytest.fixture
def program(tmp_path, monkeypatch):
    from services import acecpp
    exe = tmp_path / "yue-server"
    exe.write_text(FAKE)
    exe.chmod(exe.stat().st_mode | stat.S_IXUSR)
    for n in ("YuE2-3B-Q5_K_M.gguf", "YuE2-Vae-F32.gguf"):
        (tmp_path / n).write_bytes(b"x")
    monkeypatch.setenv("AMS_YUE2_DIR", str(tmp_path))
    monkeypatch.setenv("AMS_YUE2_MODELS", str(tmp_path))
    monkeypatch.setattr(acecpp, "gpu_vram_gb", lambda: 4.0)
    return tmp_path


def calls(program):
    return [json.loads(line) for line in (program / "calls.txt").read_text().splitlines()]


def test_installed_needs_the_program_and_both_files(program):
    assert yue.installed()
    (program / "YuE2-Vae-F32.gguf").unlink()
    assert not yue.installed()


def test_the_form_of_the_score_is_what_it_gets_as_lyrics():
    r = yue.build_request({"caption": "tech house", "seconds": 64.8, "bpm": 126, "key": "D minor", "score": "X:1\nK:Dm\n% intro\nz16|\n% pre-chorus\nz16|\n% chorus\nz16|\n"}, 7)
    assert r["lyrics"] == "[intro]\n\n[pre-chorus]\n\n[chorus]" and r["abc"].startswith("X:1") and r["style"] == "tech house, instrumental"
    assert r["seed"] == r["lm_seed"] == 7 and r["duration"] == 64.8 and r["steps"] == 32 and r["output_format"] == "wav16"
    free = yue.build_request({"caption": "reggae, instrumental", "seconds": 900, "bpm": 92.4, "key": "A minor", "score": ""}, None)
    assert free["abc"] == "" and free["style"] == "reggae, instrumental, 92 BPM, A minor" and free["duration"] == 360 and free["lyrics"].startswith("[intro]")


def test_the_memory_it_asks_for():
    song = lambda s, letters: {"style": "a" * 200, "lyrics": "", "abc": "b" * letters, "duration": s}  # noqa: E731
    short, long = song(64.8, 1050), song(214, 2600)
    assert yue.context_for(short, 4) == 4608                             # in one piece
    assert yue.context_for(long, 4) == yue.context_for(long, 4.3) == 8448        # the song fits, in pieces
    assert yue.context_for(long, 12) > 2 * 5350 + 2600 and yue.context_for(song(355, 5000), 24) <= yue.CONTEXT
    assert yue.context_for({**short, "abc": ""}, 0) > 4096 + 1620        # the model writes the score itself


def test_one_bar_from_the_first_code_to_the_sound(program):
    lines = FAKE.split('"""')[1].replace("\\n", "\n").split("\n")

    def run():
        state, seen = {}, []
        for i, line in enumerate(lines):
            got = yue.progress(line, 64.8, state, 10.0 * i)
            if got:
                seen.append(got)
        yue.keep_times(state)
        return seen
    for seen in (run(), run()):                                          # the second song knows the times of the first one
        bars = [b for _, b, _ in seen]
        assert bars == sorted(bars) and bars[0] == 0 and bars[-1] == 1000 and len(set(bars)) >= 8
    assert {w for w, _, _ in seen} == {"writing the music", "making the sound", "turning the music into sound"}
    assert json.loads((program / "times.json").read_text()) == {"music": 20.0, "window": 70.0, "audio": 40.0}


def test_two_takes_with_one_program(program, tmp_path):
    outs, done, steps = [str(tmp_path / f"{i}.wav") for i in (1, 2)], [], []
    secs = yue.generate({"caption": "a", "instrumental": True, "seconds": 10, "seed": 1, "score": lambda s: f"% intro\n{s}"}, outs[0], more=[{"seed": 2, "out": outs[1]}],
                        on_done=lambda *a: done.append(a), on_step=lambda *a: steps.append(a), log=lambda text: None, engine="yue2-cpp")
    asked = [json.loads(line) for line in (program / "asked.txt").read_text().splitlines()]
    assert [(r["seed"], r["abc"]) for r in asked] == [(1, "% intro\n1"), (2, "% intro\n2")]
    assert secs == 1 and done == [(0, 1.0), (1, 1.0)] and len(calls(program)) == 1 and (1000, 1000) in steps
    assert "--max-seq" in calls(program)[0]["args"] and not (program / "careful.txt").exists()


def test_a_lost_card_gets_smaller_pieces_and_that_is_remembered(program, tmp_path):
    (program / "fail").write_text("")
    song = {"caption": "a", "instrumental": True, "seconds": 10}
    yue.generate(song, str(tmp_path / "o.wav"), log=lambda text: None)
    first, second, third = calls(program)
    assert "GGML_VK_ALLOW_SYSMEM_FALLBACK" not in first["env"] and second["env"]["GGML_VK_ALLOW_SYSMEM_FALLBACK"] == "1" and "GGML_VK_MAX_NODES_PER_SUBMIT" in second["env"]
    assert "--no-fa" not in second["args"] and "--no-fa" in third["args"] and yue.careful() == 2
    yue.generate(song, str(tmp_path / "o.wav"), log=lambda text: None)
    assert len(calls(program)) == 4 and "--no-fa" in calls(program)[3]["args"]           # the next song works at once
    with pytest.raises(RuntimeError, match="Stopped."):
        yue.generate(song, str(tmp_path / "o.wav"), log=lambda text: None, cancelled=lambda: True)


def _job(program, tmp_path, monkeypatch, **more):
    from api.routes import music_gen as mg
    from services import acemusic_cpp, beats, club_remix
    song = tmp_path / "song.wav"
    song.write_bytes(b"x")
    seen = {}
    monkeypatch.setattr(beats, "ensure", lambda **k: None)
    monkeypatch.setattr(club_remix, "prepare", lambda *a, **k: (seen.update(k, asked=a[3]), {
        "mode": "keep", "bpm": 126, "tempo": 126.0, "bars": 8, "seconds": 15.2, "key": "D minor", "heard": str(song), "lyrics": "", "warnings": [], "files": [], "freedom": 2})[1])
    monkeypatch.setattr(acemusic_cpp, "remix_score", lambda plan, seed, extra: f"% intro\nchords {plan['key']} {seed}")
    monkeypatch.setattr(club_remix, "finish", lambda wav, plan, report=None: seen.update(plan=plan) or {})
    monkeypatch.setattr(mg, "_finalize", lambda wav, req, w: wav)
    monkeypatch.setattr(mg, "_keep", lambda *a: {"audio_file": a[0], "title": "x"})
    req = mg.GenerateMusicRequest(**{"engine": "yue2-cpp", "prompt": "Tech House", "source_track": str(song), "source_task": "cover", "remix_vocals": "keep",
                                     "seed": 7, "randomize_seed": False, **more})
    mg._jobs["y1"] = {"id": "y1", "status": "queued", "warnings": []}
    mg._run_engine_job("y1", req)
    return mg._jobs["y1"], seen


def test_a_remix_job(program, tmp_path, monkeypatch):
    job, seen = _job(program, tmp_path, monkeypatch, remix_voice=-3)
    assert job["status"] == "done", job.get("error")
    asked = json.loads((program / "asked.txt").read_text())
    assert asked["abc"] == "% intro\nchords D minor 7" and "tech house" in asked["style"] and "instrumental" in asked["style"]
    assert seen["plan"]["band"] is True and seen["plan"]["voice_db"] == -3 and seen["freedom"] == 2 and job["engine"] == "yue2-cpp"
    assert yue.RIGHTS in job["warnings"]                                 # what the remix may be used for is said with it


def test_what_it_cannot_do_is_said(program, tmp_path, monkeypatch):
    job, _ = _job(program, tmp_path, monkeypatch, remix_vocals="sing")
    assert job["status"] == "error" and "YuE2 cannot sing" in job["error"]
    job, _ = _job(program, tmp_path, monkeypatch, source_track="", remix_vocals="")
    assert job["status"] == "error" and job["error"] == yue.REMIX_ONLY
    job, seen = _job(program, tmp_path, monkeypatch, duration=500)
    assert job["status"] == "done" and seen["asked"] == yue.LONGEST and any("5:30" in w for w in job["warnings"])


def test_the_list_says_whether_it_is_there_and_what_it_may_be_used_for(program, monkeypatch):
    from services import capabilities, music_engines as me
    m = capabilities.get_report()["machine"]
    card = lambda: next(d for d in me.catalog(capabilities.detect_machine() if hasattr(capabilities, "detect_machine") else m) if d["id"] == "yue2-cpp")  # noqa: E731
    assert card()["installed"] is True and "non-commercial" in card()["license"] and card()["vocals"] is False
    monkeypatch.delenv("AMS_YUE2_DIR")
    assert card()["installed"] is False and card()["usable"] is False and "AI Engines → YuE2" in card()["reason"]


# ── the mix ───────────────────────────────────────────────────────────────────

SR = 44100


def _tone(f, seconds, level=0.2):
    t = np.arange(int(seconds * SR)) / SR
    return np.repeat((level * np.sin(2 * np.pi * f * t))[:, None], 2, 1).astype(np.float32)


def test_the_vocals_lie_under_the_band_and_follow_it():
    pytest.importorskip("scipy")
    from services.club_remix import under_the_band
    music = _tone(700, 24, 0.1)
    music[12 * SR:] *= 3                                                 # the drop
    voice = _tone(1000, 24, 0.5)
    voice[::SR // 2] = 0
    voice[5 * SR:6 * SR] *= 0.0
    dry, fx = under_the_band(voice, np.zeros_like(voice), music, SR)
    rms = lambda x, a, b: 20 * np.log10(np.sqrt(np.mean(x[a * SR:b * SR] ** 2)))  # noqa: E731
    assert abs(rms(dry, 18, 22) - rms(music, 18, 22) + 5) < 1.5          # 5 dB below it
    assert rms(dry, 18, 22) - rms(dry, 1, 4) > 3                         # louder in the drop
    assert np.abs(fx).max() > 0 and rms(fx, 18, 22) < rms(dry, 18, 22) - 6       # a little room
    louder, _ = under_the_band(voice, np.zeros_like(voice), music, SR, below=2)
    assert 2.5 < rms(louder, 18, 22) - rms(dry, 18, 22) < 3.5


def test_a_band_that_keeps_its_tempo_is_only_moved():
    from services.club_remix import steady_grid
    x = np.random.default_rng(0).normal(0, 0.1, (20 * SR, 2)).astype(np.float32)
    beat = 60 / 126
    y = steady_grid(x, SR, 0.02 + beat * np.arange(40), beat)
    at = round(0.02 * SR)
    assert np.array_equal(y[: 5 * SR], x[at:at + 5 * SR])
    z = steady_grid(x, SR, -0.01 + beat * np.arange(40), beat)
    assert np.allclose(z[round(0.01 * SR):SR], x[: SR - round(0.01 * SR)])


def test_finish_with_a_band_keeps_its_music(tmp_path, monkeypatch):
    sf = pytest.importorskip("soundfile")
    pytest.importorskip("librosa")
    from services import club_remix
    bar = 240 / 126
    seconds = 16 * bar
    music, voice = _tone(500, seconds, 0.2), _tone(900, seconds, 0.3)
    wav, v = str(tmp_path / "m.wav"), str(tmp_path / "v.flac")
    sf.write(wav, music, SR)
    sf.write(v, voice, SR)
    plan = {"mode": "keep", "band": True, "tempo": 126.0, "bars": 16, "seconds": seconds, "voice": v, "voice_db": 0, "kit": "house",
            "plan": [{"part": "intro", "at": 0, "bars": 4, "song": [0]}, {"part": "verse", "at": 4, "bars": 8, "song": [0, 4]}, {"part": "outro", "at": 12, "bars": 4, "song": [8]}]}
    monkeypatch.setattr(club_remix, "without_singing", lambda path: pytest.fail("its music is not separated"))
    tracks = club_remix.finish(wav, plan, tracker=lambda x, sr: {"beats": bar / 4 * np.arange(64)}, split=lambda *a: None)
    assert list(tracks) == ["Vocals", "Vocal effects", "Music"]
    out, sr = sf.read(wav)
    parts = sum(sf.read(f)[0] for f in tracks.values())
    assert sr == SR and len(out) == round(seconds * SR) and np.abs(out).max() < 0.95
    assert np.corrcoef(out[:, 0], parts[:, 0])[0, 1] > 0.99
    plan["mode"] = "none"
    sf.write(wav, music, SR)
    assert list(club_remix.finish(wav, plan, tracker=lambda x, sr: {"beats": bar / 4 * np.arange(64)}, split=lambda *a: None)) == ["Music"]
