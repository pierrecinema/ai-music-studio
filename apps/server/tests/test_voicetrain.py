"""A trained voice: putting it into the model file of audio.cpp and taking it out again, the time limit, the voice file."""
import sys
import time

import numpy as np
import pytest
import soundfile as sf

from services import myvoice, voicetrain as v

PLACES = {"one": [100, 8, 64], "two": [900, 32, 32]}


@pytest.fixture
def model(tmp_path, monkeypatch):
    monkeypatch.setattr(v, "_places", PLACES)
    rng = np.random.default_rng(1)
    raw = bytearray(rng.integers(0, 255, 3000, dtype=np.uint8).tobytes())
    for at, r, c in PLACES.values():
        raw[at:at + v.size_of(r, c)] = v.pack(rng.normal(size=(r, c)))
    f = tmp_path / "model.gguf"
    f.write_bytes(raw)
    return f


def training(path, seed=2, layers=("one", "two")):
    rng, out = np.random.default_rng(seed), {}
    for n in layers:
        _, r, c = PLACES[n]
        out[n + ".A"], out[n + ".B"] = rng.normal(size=(4, c)).astype(np.float16), rng.normal(size=(r, 4)).astype(np.float16)
    np.savez(path, **out)
    return str(path)


def layer(f, name):
    at, r, c = PLACES[name]
    return v.unpack(f.read_bytes()[at:at + v.size_of(r, c)], r, c)


def test_quantised_like_the_model():
    w = np.random.default_rng(3).normal(size=(16, 64)).astype(np.float32)
    assert np.abs(v.unpack(v.pack(w), 16, 64) - w).max() < np.abs(w).max() / 127
    assert not v.unpack(v.pack(np.zeros((1, 32))), 1, 32).any()


def test_put_in_and_out_again(model, tmp_path):
    before = model.read_bytes()
    v.put_into(model, None)
    assert not (tmp_path / "original.bin").exists()                  # nobody trained: nothing is written
    a, b = training(tmp_path / "a.npz"), training(tmp_path / "b.npz", 5, ("two",))
    base = {n: layer(model, n) for n in PLACES}
    v.put_into(model, a)
    z = np.load(a)
    for n in PLACES:
        want = base[n] + z[n + ".B"].astype(np.float32) @ z[n + ".A"].astype(np.float32)
        assert np.abs(layer(model, n) - want).max() < np.abs(want).max() / 100
    v.put_into(model, b)
    assert (layer(model, "one") == base["one"]).all() and (layer(model, "two") != base["two"]).any()
    v.put_into(model, None)
    assert model.read_bytes() == before


def test_a_crash_in_the_middle_is_repaired(model, tmp_path):
    before = model.read_bytes()
    a = training(tmp_path / "a.npz")
    v.put_into(model, a)
    good = model.read_bytes()
    (tmp_path / "voice.txt").write_text("")
    model.write_bytes(good[:120] + b"\0" * 300 + good[420:])
    v.put_into(model, a)
    assert model.read_bytes() == good
    v.put_into(model, None)
    assert model.read_bytes() == before


def test_a_newly_installed_model_gets_the_voice_again(model, tmp_path):
    before, a = model.read_bytes(), training(tmp_path / "a.npz")
    v.put_into(model, a)
    good = model.read_bytes()
    model.write_bytes(before)
    v.put_into(model, a)
    assert model.read_bytes() == good


def test_only_fitting_trainings_are_used(model, tmp_path):
    assert v.valid(training(tmp_path / "a.npz"))
    np.savez(tmp_path / "b.npz", **{"one.A": np.zeros((4, 3)), "one.B": np.zeros((8, 4))})
    np.savez(tmp_path / "c.npz", **{"other.A": np.zeros((4, 64)), "other.B": np.zeros((8, 4))})
    (tmp_path / "d.npz").write_bytes(b"nothing")
    assert not any(v.valid(str(tmp_path / f"{n}.npz")) for n in "bcd")


def test_a_softer_training(model, tmp_path):
    training(tmp_path / "trained.npz")
    p = v.softer(str(tmp_path / "trained.npz"), 0.5, tmp_path / "c")
    assert v.valid(p) and p == v.softer(str(tmp_path / "trained.npz"), 0.5, tmp_path / "c")
    with np.load(tmp_path / "trained.npz") as a, np.load(p) as b:
        assert np.allclose(a["one.B"] * 0.5, b["one.B"], atol=1e-3) and np.array_equal(a["one.A"], b["one.A"])


def test_a_slow_pc_makes_fewer_steps():
    f, rest = v.left(10, 100, 10)
    assert f == 0.1 and round(rest) == 90
    f, rest = v.left(10, 100, 80)                                    # 8 s for a step: the time ends it
    assert rest < v.AT_MOST and f > 0.2


def test_the_places_fit_the_model():
    v._places = None
    p = v.places()
    assert len(p) == 106 and all(c % 32 == 0 for _, _, c in p.values())
    spans = sorted((at, at + v.size_of(r, c)) for at, r, c in p.values())
    assert all(a[1] <= b[0] for a, b in zip(spans, spans[1:]))


def test_the_voice_file_carries_the_training(model, tmp_path, monkeypatch):
    monkeypatch.setattr(myvoice, "OWN", tmp_path / "voices")
    d = tmp_path / "voices" / "my-a"
    d.mkdir(parents=True)
    sf.write(d / "prompt.wav", np.zeros(44100, np.float32), 44100)
    (d / "voice.json").write_text('{"name": "A"}')
    training(d / "trained.npz")
    got = myvoice.import_voice(myvoice.export_voice("my-a", str(tmp_path / "a.amsvoice")))
    assert (tmp_path / "voices" / got["id"] / "trained.npz").read_bytes() == (d / "trained.npz").read_bytes()
    assert all(x["trained"] for x in myvoice.own_voices())


@pytest.mark.skipif(sys.platform == "win32", reason="the stand-in program is a shell script")
def test_training_reports_and_can_be_cancelled(tmp_path, monkeypatch):
    py = tmp_path / "python"
    monkeypatch.setenv("AMS_SINGER_PYTHON", str(py))
    monkeypatch.setenv("AMS_SEEDVC_DIR", str(tmp_path))

    def program(body):
        py.write_text("#!/bin/sh\n" + body)
        py.chmod(0o755)
    program('echo \'{"stage": "listen", "part": 1, "parts": 2}\'\necho noise\necho \'{"step": 1, "of": 2, "loss": 1, "seconds": 1}\'\necho x > "$6"\necho \'{"done": true}\'\n')
    said = []
    out = v.train(str(tmp_path / "prompt.wav"), lambda f, t, rest=None: said.append((round(f, 2), t)), lambda: False)
    assert out.endswith("trained.npz") and (0.15, "Listening to your recording") in said and said[-1][1] == "Learning your voice"
    program('echo \'{"error": "no memory"}\'\n')
    with pytest.raises(RuntimeError, match="no memory"):
        v.train(str(tmp_path / "prompt.wav"), lambda *a: None, lambda: False)
    program("exit 1\n")
    with pytest.raises(RuntimeError, match="training stopped"):
        v.train(str(tmp_path / "prompt.wav"), lambda *a: None, lambda: False)
    program("exec sleep 30\n")
    t0 = time.time()
    with pytest.raises(RuntimeError, match="Cancelled"):
        v.train(str(tmp_path / "prompt.wav"), lambda *a: None, lambda: time.time() - t0 > 0.5)
    assert time.time() - t0 < 10
    assert not __import__("services.revoice", fromlist=["x"]).converter.lock.locked()


def test_all_that_was_recorded_is_learnt_from(tmp_path):
    p = tmp_path / "prompt.wav"
    sf.write(p, np.zeros(44100), 44100)
    assert v.material(str(p)) == (str(p), 0.0, v.STEPS)                  # a voice made before 1.0.178
    sf.write(tmp_path / "train.wav", np.zeros(44100 * 140), 44100)
    (tmp_path / "voice.json").write_text('{"train_sung": 60.5}')
    assert v.material(str(p)) == (str(tmp_path / "train.wav"), 60.5, 182)
