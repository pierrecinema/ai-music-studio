"""The remix job (api/routes/music_gen.py): what the music engine is asked for, and when the original vocals are put on top."""
import pytest

pytest.importorskip("fastapi")


@pytest.mark.parametrize("mode,form,free", [("keep", "[Drop]", 0), ("keep", "[Drop]", 1), ("keep", "[Drop]", 2), ("keep", "[Drop]", 3), ("none", "[Drop]", 0), ("sing", None, 1)])
def test_the_remix_job(tmp_path, monkeypatch, mode, form, free):
    from api.routes import music_gen as mg
    from services import acecpp, beats, club_remix, library
    song = tmp_path / "song.wav"
    song.write_bytes(b"x")
    asked, finished = {}, []
    plan = {"mode": mode, "wav": str(tmp_path / "laid.wav"), "heard": str(tmp_path / "heard.wav"), "bpm": 122, "tempo": 122.0, "seconds": 90.0, "key": "D minor", "warnings": ["note"], "files": [], "lyrics": "[Drop]"}
    monkeypatch.setattr(library, "_duration", lambda p: 200.0)
    monkeypatch.setattr(club_remix, "prepare", lambda path, m, bpm, secs, out, say, semitones=0, style="", power=60, freedom=0: asked.update(bpm=bpm, secs=secs) or {**plan, **({"freedom": freedom} if freedom >= 2 else {})})
    monkeypatch.setattr(club_remix, "finish", lambda wav, p, report=None: finished.append(wav) or ({"Music": str(tmp_path / "k.flac"), "Vocals": str(tmp_path / "v.flac")} if mode == "keep" else {}))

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
    req = mg.GenerateMusicRequest(engine="ace-step-cpp", prompt="afro house", source_track=str(song), remix_vocals=mode, remix_freedom=free, bpm=122, duration=90, instrumental=True)
    mg._jobs["t"] = {"id": "t", "status": "queued", "warnings": [], "results": []}
    mg._run_ace15_job("t", req)
    job = mg._jobs.pop("t")
    assert job["status"] == "done", job
    s = asked["song"]
    secs, close = (90.0, req.source_strength) if mode == "sing" else (90 + 2 * 240 / 122, (club_remix.CLOSENESS, club_remix.FREER, club_remix.FREER, club_remix.FREEST)[free])       # two bars longer than needed
    assert acecpp.cover_params(club_remix.FREER) == ("cover", 0.25) and acecpp.cover_params(club_remix.CLOSENESS) == ("cover", 0.5) and acecpp.cover_params(club_remix.FREEST) == ("cover", 0.38)
    assert (s["source_audio"], s["source_strength"], s["bpm"], s["key"], s.get("form")) == (plan["heard"], close, 122, "D minor", form) and s["seconds"] == pytest.approx(secs)
    assert ("instrumental" in s["caption"], "vocal hook" in s["caption"]) == {"keep": (free >= 2, free < 2), "none": (True, False)}.get(mode, (False, False))
    assert (asked["bpm"], asked["secs"]) == (122, 90)
    assert len(finished) == (0 if mode == "sing" else 1) and job["warnings"] == ["note"]
    assert [x["name"] for x in job["results"][0].get("stems", [])] == (["Vocals", "Music"] if mode == "keep" else [])
