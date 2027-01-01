"""Audio -> MIDI with Dettato (services/dettato_midi.py): the worker's messages, the parts, stopping. A small program stands in for the real one."""
import json
import os
import sys
import time

import pytest

np = pytest.importorskip("numpy")
sf = pytest.importorskip("soundfile")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from services import dettato_midi as dettato  # noqa: E402

TRACKS = [
    {"name": "Electric Bass finger", "program": 33, "drums": False, "notes": [[i, i + 0.5, 40, 90] for i in range(8)]},
    {"name": "Voice", "program": 52, "drums": False, "notes": [[i, i + 0.4, 64, 80] for i in range(12)]},
    {"name": "Flute", "program": 73, "drums": False, "notes": [[0, 1, 70, 80]]},
    {"name": "Drums", "program": 0, "drums": True, "notes": [[i / 2, i / 2 + 0.1, 36, 110] for i in range(16)]},
]


@pytest.fixture
def song(tmp_path, monkeypatch):
    worker = tmp_path / "dettato_worker.py"
    worker.write_text("import json, os, sys, time\nprint('@notes 0.5', flush=True)\nprint('hello', flush=True)\ntime.sleep(float(os.environ.get('WAIT', 0.7)))\n"
                      f"if os.environ.get('FAIL'): sys.exit('no memory')\njson.dump({{'tracks': json.loads({json.dumps(TRACKS)!r})}}, open(sys.argv[2], 'w'))\n")
    monkeypatch.setattr(dettato, "__file__", str(tmp_path / "dettato.py"))
    monkeypatch.setattr(dettato, "weights", lambda stage=None: str(tmp_path))
    path = tmp_path / "s.wav"
    sf.write(path, np.zeros((44100 * 2, 2)), 44100)
    return str(path)


def test_the_parts_and_the_progress(song):
    seen = []
    parts = dettato.transcribe(song, lambda f, t: seen.append((round(f, 2), t)))
    assert [(p["kind"], len(p["notes"])) for p in parts] == [("drums", 16), ("vocals", 12), ("bass", 8), ("other", 1)]
    assert any(t == "Hearing the notes" and 0.3 < f < 0.5 for f, t in seen)


def test_it_can_be_stopped_and_says_why_it_failed(song, monkeypatch):
    monkeypatch.setenv("WAIT", "30")
    t = time.time()
    with pytest.raises(RuntimeError, match="Cancelled"):
        dettato.transcribe(song, cancelled=lambda: time.time() - t > 0.6)
    assert time.time() - t < 8
    monkeypatch.setenv("WAIT", "0"); monkeypatch.setenv("FAIL", "1")
    with pytest.raises(RuntimeError, match="no memory"):
        dettato.transcribe(song)


def test_too_little_memory_is_said_before_it_starts(song, monkeypatch):
    monkeypatch.setattr(dettato, "memory_needed", lambda s: 9999.0)
    with pytest.raises(RuntimeError, match="free memory"):
        dettato.transcribe(song)


def test_the_job_puts_the_notes_on_the_beats(song, monkeypatch):
    from api.routes import audio_to_midi as a
    from services import transcribe as tr
    monkeypatch.setattr(tr, "analyze_song", lambda p, b=None: {"bpm": 120.0, "firstBeat": 0.0, "key": "C major", "relativeKey": "A minor", "keyConfidence": 1.0, "chords": []})
    job = {"started": time.time()}
    a._song_job(job, a.SongToMidiRequest(filePath=song, method="dettato", want=["vocals", "bass", "other"]))
    assert job["status"] == "done", job
    r = job["result"]
    assert [(p["stem"], p["name"], p["program"]) for p in r["parts"]] == [("vocals", "Vocals (melody)", 73), ("electric bass finger", "Electric Bass finger", 33)]
    assert r["skipped"] == ["Flute"] and r["parts"][1]["notes"][1]["startTime"] == 2.0 and r["parts"][0]["confidence"] is None


def test_the_worker_does_not_take_its_own_folder_for_the_package():
    src = open(os.path.join(os.path.dirname(dettato.__file__), "dettato_worker.py"), encoding="utf-8").read()
    assert src.index("sys.path.pop(0)") < src.index("from dettato import")
