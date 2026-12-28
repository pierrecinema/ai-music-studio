"""The arrangement of a remix (services/club_arrange.py): form, hook, sketch, levels."""
import numpy as np
import pytest

from services import club_arrange as ca

SR = 22050


def test_every_length_gets_a_whole_form():
    for want in range(8, 300, 4):
        f = ca.form(want)
        assert sum(n for _, n in f) == want and all(n > 0 and n % 4 == 0 for _, n in f)
        assert "drop" in [p for p, _ in f] and all(b[0] == "drop" for a, b in zip(f, f[1:]) if a[0] == "build")
    assert [p for p, _ in ca.form(64)] == ["intro", "verse", "build", "drop", "break", "build", "drop"]
    assert [p for p, _ in ca.form(120)].count("drop") == 3


def _like(kinds):
    return np.array([[1.0 if i == j else 0.8 if a == b else 0.1 for j, b in enumerate(kinds)] for i, a in enumerate(kinds)])


def test_the_hook_is_what_comes_back():
    sung = np.repeat([0.5, 0.4, 1.0, 0.9, 0.5, 0.4, 0.0, 1.0, 0.9], 8)
    parts = ca.song_parts(sung, _like("abCDefgCD"))
    assert parts["hooks"] == [(16, 16), (56, 16)] and parts["verses"] == [0, 8, 32, 40]
    plan = ca.sections(64, parts)
    drops = [s["song"] for s in plan if s["part"] == "drop"]
    assert drops == [[16, 20, 24, 28], [56, 60, 64, 68]] and [s["at"] for s in plan] == [0, 8, 16, 20, 36, 44, 48]


def test_a_short_song_still_makes_a_plan():
    parts = ca.song_parts(np.ones(8), np.ones((1, 1)))
    assert parts == {"hooks": [(0, 8)], "verses": [0]}
    assert all(0 <= b < 8 for s in ca.sections(96, parts) for b in s["song"])
    assert ca.song_parts(np.zeros(16), _like("ab"))["hooks"]


def test_the_beats_of_the_new_music_are_matched_to_the_plan():
    beat = 60 / 124
    t = np.arange(4, 250) * beat + 0.05 * np.sin(np.arange(4, 250) / 40)
    where = ca.beat_positions(t, beat, 260 * beat)
    assert np.abs(where[4:250] - t).max() < 0.006 and len(where) == 262
    assert ca.beat_positions(np.arange(0, 120, 60 / 101), beat, 120) is None                 # another tempo: hands off


def test_music_with_its_own_tempo_is_followed_beat_by_beat():
    beat, own = 60 / 124, 60 / 125.9
    t = 0.2 + own * np.arange(130)
    assert ca.beat_positions(t, beat, 60) is None
    where = ca.own_beats(np.delete(t, [40, 41]), 2, beat, 60)              # two beats not heard, bar 1 begins at the third beat
    assert np.abs(where[:120] - t[2:122]).max() < 0.005 and len(where) >= 60 / beat
    assert ca.own_beats(0.2 + 60 / 150 * np.arange(130), 0, beat, 60) is None
    assert ca.own_beats(np.cumsum(np.random.default_rng(1).uniform(0.2, 0.8, 130)), 0, beat, 60) is None


def test_the_voice_is_set_by_ear_and_not_by_the_bass():
    t = np.arange(SR * 8) / SR
    bass = 0.5 * np.sin(2 * np.pi * 45 * t)
    synth = 0.02 * np.sin(2 * np.pi * 900 * t)
    voice = np.repeat((0.2 * np.sin(2 * np.pi * 1000 * t))[:, None], 2, 1)
    g = ca.voice_gain(voice, np.repeat((bass + synth)[:, None], 2, 1), SR)
    assert 0.2 * g / 0.02 < 10 ** (0 / 20)                                               # not far above the synth, whatever the bass does


def test_the_tuning_of_a_song_is_heard():
    pytest.importorskip("librosa")
    t = np.arange(SR * 30) / SR
    x = sum(0.1 * np.sin(2 * np.pi * f * 2 ** (-25 / 1200) * t) for f in (293.66, 349.23, 440.0, 587.33))
    assert ca.tuning(np.repeat(x[:, None], 2, 1), SR) == pytest.approx(-25, abs=5)


def test_sketch_and_vocals_follow_the_plan():
    pytest.importorskip("librosa")
    bar = 0.5
    parts = {"hooks": [(8, 8)], "verses": [0]}
    plan = ca.sections(64, parts)
    n = int(16 * bar * SR)
    x = np.repeat((0.3 * np.sin(2 * np.pi * 440 * np.arange(n) / SR))[:, None], 2, 1).astype(np.float32)
    y = ca.sketch(x, SR, bar, plan, np.zeros((int(16 * bar * SR), 2), np.float32))
    assert len(y) == int(64 * bar * SR) and np.abs(y).max() <= 0.91
    last_beat = y[int((20 * bar - bar / 8) * SR):int(20 * bar * SR)]
    assert np.abs(last_beat).max() < 0.1                                                     # silence before the drop
    dry, fx = ca.vocals(x, SR, bar, plan)
    level = lambda k: float(np.abs(dry[int((k + .3) * bar * SR):int((k + .7) * bar * SR)]).max())  # noqa: E731
    assert len(dry) == len(fx) == len(y) and level(0) == 0 and level(10) > 0.2 and level(22) > 0.2 and np.abs(fx).max() > 0
