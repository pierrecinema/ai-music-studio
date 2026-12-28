"""Following the beats of a song (services/beats.py) and laying it on a grid (services/club_remix.py)."""
import numpy as np
import pytest

from services import beats, club_remix as cr


def logits(times, seconds, ones=()):
    """what the model would say: a peak at every beat"""
    n = int(seconds * beats.FPS)
    f = np.arange(n) / beats.FPS
    say = lambda ts: np.max([4 - ((f - t) / 0.012) ** 2 for t in ts], 0).clip(-9) if len(ts) else np.full(n, -9.0)  # noqa: E731
    return say(times), say(ones)


def band(start, bpms):
    t = [start]
    for b in bpms:
        t.append(t[-1] + 60 / b)
    return np.array(t)


def test_a_song_made_on_a_grid_gets_its_exact_tempo():
    t = 0.052 + np.arange(200) * 60 / 130
    beat, one = logits(t, 95, t[0::4])
    r = beats.track(np.zeros(95 * beats.SR, np.float32), beats.SR, listen=lambda spec: (beat, one))
    assert r["bpm"] == 130 and r["steady"] and r["one"] == 0 and r["sure"] > 5
    assert np.abs(r["beats"][:200] - t).max() < 0.006


def test_a_song_whose_tempo_wanders_is_followed():
    t = band(0.4, 96 + 3 * np.sin(np.arange(180) / 25))
    beat, one = logits(t, 116, t[2::4])
    r = beats.track(np.zeros(116 * beats.SR, np.float32), beats.SR, listen=lambda spec: (beat, one))
    assert not r["steady"] and r["one"] == 2
    assert np.abs(r["beats"][:len(t)] - t[:len(r["beats"])]).max() < 0.02


def test_a_jump_of_half_a_beat_does_not_change_the_tempo():
    a = np.arange(64) * 60 / 128
    t = np.concatenate([a, a[-1] + 90 / 128 + np.arange(64) * 60 / 128])
    beat, one = logits(t, 62, t[0::4])
    r = beats.track(np.zeros(62 * beats.SR, np.float32), beats.SR, listen=lambda spec: (beat, one))
    assert abs(r["bpm"] - 128) < 0.1 and not r["steady"]


def test_no_rhythm_and_no_model():
    quiet = np.full(3000, -9.0)
    assert beats.track(np.zeros(60 * beats.SR, np.float32), beats.SR, listen=lambda spec: (quiet, quiet)) is None
    assert beats.track(np.zeros(beats.SR, np.float32), beats.SR, folder="/nowhere") is None


def test_a_wrong_download_is_not_kept(tmp_path):
    import io
    said = []
    assert beats.ensure(str(tmp_path), said.append, opener=lambda req, timeout: io.BytesIO(b"not a model")) is None
    assert said and not list(tmp_path.iterdir())


def test_the_triangles_are_those_the_model_was_trained_with():
    librosa = pytest.importorskip("librosa")
    want = librosa.filters.mel(sr=beats.SR, n_fft=beats.FFT, n_mels=beats.MELS, fmin=30, fmax=11000, norm=None)
    assert np.abs(beats._mel() - want).max() < 1e-4


@pytest.mark.parametrize("counted,step", [(96, 1), (48, 2), (192, 0.5)])
def test_beats_cover_the_song_in_the_counted_tempo(counted, step):
    t = 1.0 + np.arange(100) * 60 / 96
    times, one = cr.beat_times({}, {"beats": t, "one": 2}, counted, 64.0)
    assert times[0] <= 0 and times[-1] >= 64 and np.allclose(np.diff(times), 60 / 96 * step)
    assert np.isclose((times[one] - t[2]) % (60 / 96 * step * 4), 0) or np.isclose((times[one] - t[2]) % (60 / 96 * step * 4), 60 / 96 * step * 4)


def test_every_beat_lands_on_the_grid():
    sr = 44100
    t = band(0.3, 100 + 6 * np.sin(np.arange(60) / 9))
    x = np.zeros((int((t[-1] + 1) * sr), 2), np.float32)
    x += 0.02 * np.sin(2 * np.pi * 110 * np.arange(len(x)) / sr)[:, None]
    for s in t:
        a = int(s * sr)
        x[a:a + 200] += (np.random.default_rng(1).normal(0, 0.5, 200) * np.exp(-np.arange(200) / 40))[:, None]
    y = cr.to_grid(x, sr, t, 60 / 104)
    e = np.abs(y[:, 0])
    for k in range(2, 55):
        near = int(k * 60 / 104 * sr)
        hit = near - 1200 + int(np.argmax(e[near - 1200:near + 1200] > 0.2))
        assert abs(hit - near) < 0.012 * sr, k
