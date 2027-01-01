"""The voice exchange in pieces that stay on the disk, and going on with a song after the PC went down."""
import json
import sys
import time

import numpy as np
import pytest
import soundfile as sf

from services import revoice, unfinished, voicecpp, voicepieces as vp

SR = 16000


def singing(*lines: tuple[float, float], total: float) -> np.ndarray:
    t = np.arange(int(total * SR)) / SR
    x = np.zeros(len(t), np.float32)
    for a, b in lines:
        i, j = int(a * SR), int(b * SR)
        x[i:j] = (0.3 * np.sin(2 * np.pi * 220 * t[i:j]) * (1 + 0.5 * np.sin(2 * np.pi * 0.7 * t[i:j]))).astype(np.float32)
    return x


@pytest.fixture(autouse=True)
def home(tmp_path, monkeypatch):
    monkeypatch.setattr(vp, "FOLDER", tmp_path / "pieces")
    monkeypatch.setattr(unfinished, "FOLDER", tmp_path / "unfinished")
    monkeypatch.setattr(revoice, "CACHE", tmp_path / "cache")


def test_pieces_leave_out_the_silence_and_give_the_same_song():
    x = singing((20, 32), (33, 60), (75, 185), (186.5, 190), total=200)          # 110 s without a pause too
    pieces = vp.split(x, SR)
    made = [vp.take(x, SR, p) for p in pieces]
    assert all(len(m) / SR <= vp.LONGEST + 2 for m in made) and len(made) >= 4
    assert sum(len(m) for m in made) / SR < 160                                  # 47 s of silence are left out
    for rate in (SR, 22050):                                                     # the new voice may have another rate
        out = np.zeros(round(len(x) * rate / SR), np.float32)
        for p, m in zip(pieces, made):
            new = m if rate == SR else np.interp(np.arange(round(len(m) * rate / SR)) * SR / rate, np.arange(len(m)), m).astype(np.float32)
            vp.put(out, new, rate, SR, p)
        want = x if rate == SR else np.interp(np.arange(len(out)) * SR / rate, np.arange(len(x)), x)
        assert np.abs(out - want).max() < (1e-3 if rate == SR else 0.03)


def test_silence_and_short_clips_are_one_piece():
    assert vp.split(np.zeros(SR * 5, np.float32), SR) == [[(0, SR * 5, 0, 0)]]
    assert len(vp.split(singing((0, 12), total=12), SR)) == 1


@pytest.fixture
def card(tmp_path, monkeypatch):
    calls = []

    def convert(src, target, out, steps, auto_f0, step, cancelled, shift=0, trained=None):
        calls.append(src)
        if card_.get("dies") == len(calls):
            raise KeyboardInterrupt                                              # the PC goes down: nothing after this runs
        x, sr = sf.read(src, dtype="float32")
        for _ in range(revoice.chunk_count(len(x) / sr, 20)):
            for i in range(steps):
                step(i + 1, steps)
        sf.write(out, x * 0.5, sr, subtype="FLOAT")
        return out
    card_ = {"calls": calls}
    monkeypatch.setattr(voicecpp, "convert", convert)
    monkeypatch.setattr(voicecpp, "forgive", lambda: None)
    sf.write(str(tmp_path / "ref.wav"), np.zeros(SR * 20), SR)
    return card_


def go(tmp_path, x, texts=None, shift=0):
    sf.write(str(tmp_path / "in.wav"), x, SR, subtype="FLOAT")
    seen = []
    done = revoice.Converter._on_vulkan(str(tmp_path / "in.wav"), str(tmp_path / "ref.wav"), str(tmp_path / "out.wav"), 4, False, 9,
                                        lambda t, f=None: seen.append((t, f)), lambda: False, shift)
    return done, seen


def test_after_a_crash_only_what_is_missing_is_done(tmp_path, card):
    x = singing((0, 40), (45, 85), (90, 130), total=135)
    card["dies"] = 3
    with pytest.raises(KeyboardInterrupt):
        go(tmp_path, x)
    card["dies"] = 0
    card["calls"].clear()
    done, seen = go(tmp_path, x)
    assert done and len(card["calls"]) == 1
    out, _ = sf.read(done, dtype="float32")
    assert len(out) == len(x) and np.abs(out - x * 0.5).max() < 1e-3
    parts = [f for _, f in seen if f is not None]
    assert parts[0] > 0.6 and parts == sorted(parts) and parts[-1] > 0.95         # the bar starts where it was
    card["calls"].clear()
    go(tmp_path, x, shift=-12)                                                    # another height is another voice exchange
    assert len(card["calls"]) == 3
    card["calls"].clear()
    vp.clear()
    go(tmp_path, x)
    assert len(card["calls"]) == 3


def test_a_piece_cut_off_while_it_was_written_does_not_count():
    vp.keep("a", np.ones(100, np.float32), SR)
    assert vp.kept("a")[0].shape == (100,)
    (vp.FOLDER / "b.wav").write_bytes(b"RIFF")
    assert vp.kept("b") is None and vp.kept("c") is None


def test_the_separation_is_kept_by_what_is_in_the_file(tmp_path, monkeypatch):
    asked, v = [], np.full((SR, 2), 0.1, np.float32)

    def separate(path, drums=None):
        asked.append(path)
        if drums is not None:
            drums.append(v * 2)
        return v, v, SR
    monkeypatch.setattr(revoice, "separate", separate)
    for n in "ab":
        sf.write(str(tmp_path / f"{n}.wav"), v, SR)
    drums: list = []
    revoice.separate_cached(str(tmp_path / "a.wav"))
    revoice.separate_cached(str(tmp_path / "b.wav"))
    assert len(asked) == 1
    revoice.separate_cached(str(tmp_path / "a.wav"), drums=drums)
    revoice.separate_cached(str(tmp_path / "b.wav"), drums=drums)
    assert len(asked) == 2 and np.allclose(drums[0], drums[1])


def test_the_song_goes_on(tmp_path, monkeypatch):
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from api.routes import music_gen as m
    app = FastAPI()
    app.include_router(m.router, prefix="/music")
    web = TestClient(app)
    wav, kept = tmp_path / "s.wav", []
    sf.write(str(wav), np.zeros(SR), SR)
    req = m.GenerateMusicRequest(prompt="soul, warm", title="Night", singer_voice="my-a", queue=3)
    unfinished.save("old", "song", req.model_dump(), str(wav), seed=777, seconds=144.2, engine="ace-step-cpp-xl")
    monkeypatch.setattr(m, "_revoice", lambda job, w, r, label, warnings: kept.append((w, r.queue)))
    monkeypatch.setattr(m, "_finalize", lambda w, r, warnings: w)
    monkeypatch.setattr(m, "_keep", lambda p, r, seed, secs, engine: {"audio_file": p, "library_id": "x", "title": r.title, "s": (seed, engine)})
    songs = web.get("/music/unfinished").json()["songs"]
    assert [s["title"] for s in songs] == ["Night"]
    job = web.post(f"/music/unfinished/{songs[0]['id']}/continue").json()["jobId"]
    end = time.time() + 10
    while m._jobs[job]["status"] not in ("done", "error") and time.time() < end:
        time.sleep(0.02)
    assert m._jobs[job]["status"] == "done", m._jobs[job]
    assert m._jobs[job]["results"][0]["s"] == (777, "ace-step-cpp-xl") and kept[0][1] == 1
    assert web.get("/music/unfinished").json()["songs"] == [] and not list(unfinished.FOLDER.iterdir())
    unfinished.save("old", "song", req.model_dump(), str(wav))
    songs = web.get("/music/unfinished").json()["songs"]
    assert web.delete(f"/music/unfinished/{songs[0]['id']}").json()["ok"] and web.get("/music/unfinished").json()["songs"] == []
    assert web.delete("/music/unfinished/..").status_code in (404, 405, 200)
    assert web.post("/music/unfinished/nothing/continue").status_code == 404


def test_a_running_job_is_not_offered(monkeypatch):
    from api.routes import music_gen as m
    unfinished.save("now", "revoice", {"audio_file": "/x.wav", "voices": ["a"], "mode": "full", "title": ""})
    assert len(m._unfinished()) == 1
    monkeypatch.setitem(m._jobs, "now", {"id": "now", "status": "running"})
    assert m._unfinished() == []


def test_a_finished_duet_gets_both_voices(tmp_path, monkeypatch):
    """Library -> Change the voice -> Duet: the parts go to the two voices, the library's file stays as it is"""
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from api.routes import music_gen as m
    from services import library, soulx
    app = FastAPI()
    app.include_router(m.router, prefix="/music")
    web = TestClient(app)
    song, got = tmp_path / "duet.wav", {}
    sf.write(str(song), np.full((SR, 2), 0.1), SR)
    before = song.read_bytes()
    track = {"id": "t", "title": "Night (before the voice exchange)", "prompt": "pop", "lyrics": "[Verse 1 - Female]\na\n[Verse 2 - Male]\nb", "seed": 777,
             "settings": {"voice": "duet", "language": "English"}}
    monkeypatch.setattr(library, "list_tracks", lambda: [track])
    monkeypatch.setattr(soulx, "voices", lambda: [{"id": "he"}, {"id": "she"}])
    monkeypatch.setattr(revoice, "problem_with", lambda v: None)
    monkeypatch.setattr(revoice, "voice_name", lambda v: v.title())
    monkeypatch.setattr(revoice, "separate", lambda p: (np.full((SR, 2), 0.1, "f4"), np.zeros((SR, 2), "f4"), SR))
    monkeypatch.setattr(revoice, "_has_vocals", lambda v, mu: True)

    def parts(path, voices, lyrics, language, steps, report, cancelled, words, sex, out):
        got.update(path=path, voices=voices, language=language, steps=steps, sex=sex)
        report(50, "He sings: Changing the voice: 50 %")
        sf.write(out, np.zeros((SR, 2)), SR)
        return []
    monkeypatch.setattr(revoice, "revoice_parts", parts)
    monkeypatch.setattr(m, "_finalize", lambda w, r, warnings: w)
    monkeypatch.setattr(m, "_keep", lambda p, r, seed, secs, engine: {"audio_file": p, "title": r.title, "seed": seed, "settings": r.ui_settings})
    body = {"audio_file": str(song), "mode": "full", "library_id": "t", "title": track["title"], "steps": 40, "parts": ["she", "he"], "man": "he", "woman": "she"}
    job = web.post("/music/revoice", json=body).json()["jobId"]
    end = time.time() + 10
    while m._jobs[job]["status"] not in ("done", "error") and time.time() < end:
        time.sleep(0.02)
    assert m._jobs[job]["status"] == "done", m._jobs[job]
    r = m._jobs[job]["results"]
    assert len(r) == 1 and r[0]["title"] == "Night - She + He" and r[0]["seed"] == 777 and r[0]["settings"]["voice"] == "duet"
    assert got == {"path": str(song), "voices": ["she", "he"], "language": "English", "steps": 40, "sex": {"he": "male", "she": "female"}}
    assert song.read_bytes() == before and not unfinished.items()
    assert web.post("/music/revoice", json={**body, "parts": ["gone", "he"]}).status_code == 400
