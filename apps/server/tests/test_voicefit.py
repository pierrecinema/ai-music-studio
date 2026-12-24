"""The best setting of a trained voice is measured once and used for its sung songs."""
import json
from pathlib import Path

import numpy as np
import pytest
import soundfile as sf

from services import myvoice, revoice, soulx, voicefit


@pytest.fixture
def voice(tmp_path, monkeypatch):
    monkeypatch.setattr(myvoice, "OWN", tmp_path / "own")
    d = tmp_path / "own" / "my-a"
    d.mkdir(parents=True)
    x = np.random.default_rng(1).normal(0, 0.1, 22050 * 30).astype(np.float32)
    for f in ("prompt.wav", "train.wav"):
        sf.write(d / f, x, 22050)
    (d / "trained.npz").write_bytes(b"x")
    (d / "test.wav").write_bytes(b"x")
    (d / "voice.json").write_text(json.dumps({"name": "A", "gender": "female", "f0": 0, "own": True, "train_sung": 10}))
    demo = tmp_path / "demo.wav"
    sf.write(demo, x, 22050)
    monkeypatch.setattr(soulx, "voices", lambda: [{"id": i, "gender": g, "demo": str(demo)} for i, g in (("m1-a", "male"), ("f1-a", "female"), ("f1-b", "female"), ("f2-a", "female"))])
    monkeypatch.setattr(soulx, "voice_dir", lambda v: d)
    monkeypatch.setattr(revoice, "auto_shift", lambda a, b: 0)
    return d


def test_the_most_alike_of_the_clean_ones():
    assert voicefit.choose([[0.5, 0.70, 0.60], [1.0, 0.75, 0.57]])[0] == 1.0
    assert voicefit.choose([[0.5, 0.70, 0.60], [1.0, 0.80, 0.50]])[0] == 0.5        # more alike, but hoarse
    assert voicefit.choose([[0.5, 0.70, 0.60], [1.0, 0.67, 0.60]])[0] == 0.5
    assert voicefit.choose([[0.5, 0.70, 0.60], [1.0, 0.695, 0.60]])[0] == 1.0       # as good as the same: the stronger one


def test_it_is_measured_stored_and_used(voice, monkeypatch):
    made = []

    def convert(src, target, out, steps, auto, report, cancelled, shift, strength):
        made.append(strength)
        Path(out).write_bytes(b"x")
    monkeypatch.setattr(revoice.converter, "convert", convert)
    monkeypatch.setattr(voicefit, "_measure", lambda person, files: [[0.7 + 0.1 * ("1.0" in f), 0.6] for f in map(lambda p: Path(p).name, files)])
    assert revoice.sung_training("my-a") == 0.5
    seen = []
    r = voicefit.fit("my-a", lambda p, t: seen.append(p), lambda: False)
    assert made == [0.5, 1.0, 0.5, 1.0] and r["strength"] == 1.0 and r["like"] == 80 and seen == sorted(seen)
    assert revoice.sung_training("my-a") == 1.0 and not (voice / "test.wav").exists()
    myvoice.set_fit("my-a", None)
    assert revoice.sung_training("my-a") == 0.5


def test_a_song_goes_first(voice, monkeypatch):
    state, tried = {"busy": False}, []

    def convert(src, target, out, steps, auto, report, cancelled, shift, strength):
        tried.append(strength)
        if len(tried) == 1:
            state["busy"] = True                         # a song starts during the first example
            assert cancelled()
            raise RuntimeError("Cancelled")
        Path(out).write_bytes(b"x")
    monkeypatch.setattr(revoice.converter, "convert", convert)
    monkeypatch.setattr(voicefit.time, "sleep", lambda s: state.update(busy=False))
    monkeypatch.setattr(voicefit, "_measure", lambda person, files: [[0.7, 0.6]] * len(files))
    voicefit.fit("my-a", lambda p, t: None, lambda: False, lambda: state["busy"])
    assert tried == [0.5, 0.5, 1.0, 0.5, 1.0]


def test_a_training_in_between_wins(voice, monkeypatch):
    monkeypatch.setattr(revoice.converter, "convert", lambda *a: Path(a[2]).write_bytes(b"x"))

    def measure(person, files):
        (voice / "trained.npz").unlink()
        return [[0.7, 0.6]] * len(files)
    monkeypatch.setattr(voicefit, "_measure", measure)
    with pytest.raises(RuntimeError, match="Cancelled"):
        voicefit.fit("my-a", lambda p, t: None, lambda: False)
    assert "fit" not in json.loads((voice / "voice.json").read_text())


def test_the_examples_are_two_singers(monkeypatch):
    monkeypatch.setattr(soulx, "voices", lambda: [{"id": i, "gender": i[0], "demo": i} for i in ("f1-clear", "f1-power", "f2-power", "f3-clear", "m1-x")])
    assert voicefit._examples("f") == ["f1-clear", "f2-power"]
