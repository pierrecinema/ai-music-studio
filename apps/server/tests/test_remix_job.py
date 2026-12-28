"""The remix job (api/routes/music_gen.py): what the music engine is asked for, and when the original vocals are put on top."""
import pytest

pytest.importorskip("fastapi")


@pytest.mark.parametrize("mode,engine_task", [("keep", "complete"), ("none", None)])
def test_the_remix_job(tmp_path, monkeypatch, mode, engine_task):
    from api.routes import music_gen as mg
    from services import acecpp, beats, club_remix, library
    song = tmp_path / "song.wav"
    song.write_bytes(b"x")
    asked, finished = {}, []
    plan = {"mode": mode, "wav": str(tmp_path / "laid.wav"), "heard": str(tmp_path / "heard.wav"), "bpm": 122, "tempo": 122.0, "seconds": 90.0, "key": "D minor", "warnings": ["note"]}
    monkeypatch.setattr(library, "_duration", lambda p: 200.0)
    monkeypatch.setattr(club_remix, "ensure_base", lambda *a: asked.setdefault("base", True))
    monkeypatch.setattr(club_remix, "prepare", lambda path, m, bpm, secs, out, say, semitones=0, style="": asked.update(bpm=bpm, secs=secs) or plan)
    monkeypatch.setattr(club_remix, "finish", lambda wav, p: finished.append(wav) or {"Kick": str(tmp_path / "k.flac"), "Vocals": str(tmp_path / "v.flac")})

    def generate(song, wav, on_done=None, **k):
        asked["song"] = song
        on_done(0, song["seconds"])
    monkeypatch.setattr(acecpp, "generate", generate)
    monkeypatch.setattr(mg, "_fade_end", lambda *a: None)
    monkeypatch.setattr(mg, "_device_text", lambda cpp=False: "test")
    monkeypatch.setattr(mg, "_finalize", lambda wav, req, w: wav)
    monkeypatch.setattr(mg, "_keep", lambda *a: {"audio_file": "x.flac", "title": "t"})
    monkeypatch.setattr(beats, "ensure", lambda **k: None)                  # no download in a test
    monkeypatch.setattr(library, "add_stems", lambda stems, title, **k: [{"stem": n, "path": n + ".flac"} for n in stems] if k["bpm"] == 122.0 else [])
    req = mg.GenerateMusicRequest(engine="ace-step-cpp", prompt="afro house", source_track=str(song), remix_vocals=mode, bpm=122, duration=90, instrumental=True)
    mg._jobs["t"] = {"id": "t", "status": "queued", "warnings": [], "results": []}
    mg._run_ace15_job("t", req)
    job = mg._jobs.pop("t")
    assert job["status"] == "done", job
    s = asked["song"]
    assert (s["source_audio"], s["seconds"], s["bpm"], s["key"], s.get("source_task")) == (plan["heard"], 90.0, 122, "D minor", engine_task)
    assert (asked["bpm"], asked["secs"], bool(asked.get("base"))) == (122, 90, mode == "keep")
    assert len(finished) == (1 if mode == "keep" else 0) and job["warnings"] == ["note"]
    assert [x["name"] for x in job["results"][0].get("stems", [])] == (["Vocals", "Kick"] if mode == "keep" else [])
