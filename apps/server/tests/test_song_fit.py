"""A new song is moved to the height where an own voice sounds like its owner; the drums and the length stay."""
import numpy as np
import pytest

from services import revoice, singstyle
from services.transpose import transpose

SR = 44100


@pytest.mark.parametrize("sung,want", [(62.3, None),        # an octave down is already right: 6.4 above the speaking pitch
                                       (57.2, (4, -8)),     # 13.3 above: an octave lower than the music, and that 4 higher
                                       (56.0, (-4, -4)),    # 12.1 above: the whole song lower
                                       (51.0, None),        # 7 above: fine as it is
                                       (20.0, None)])       # nothing helps
def test_the_height_of_a_new_song(monkeypatch, sung, want):
    monkeypatch.setattr(revoice, "voice_info", lambda v: {"f0": 103.0} if v == "my-a" else {})
    monkeypatch.setattr(singstyle, "notes", lambda x, sr: np.full(200, sung))
    got = revoice.song_fit("my-a", np.zeros((10, 2)), SR)
    assert got == want
    if got:
        assert (got[1] - got[0]) % 12 == 0                  # in tune with the music
    assert revoice.song_fit("built-in", np.zeros((10, 2)), SR) is None


@pytest.mark.parametrize("f0,sung,want", [(151.0, 62.1, (0, -12)),  # 11.7 above a low woman's voice: an octave lower, the music stays
                                          (92.0, 54.0, (-4, -4)),   # a deep man's voice would end too deep
                                          (210.0, 63.0, None)])     # 7 above a high voice: fine
def test_high_singing_goes_an_octave_down_when_there_is_room(monkeypatch, f0, sung, want):
    monkeypatch.setattr(revoice, "voice_info", lambda v: {"f0": f0})
    monkeypatch.setattr(singstyle, "notes", lambda x, sr: np.full(200, sung))
    assert revoice.song_fit("my-a", np.zeros((10, 2)), SR) == want


def test_the_octave_of_a_finished_song():
    assert revoice.octave(11.5, 151) == -12 and revoice.octave(8, 151) == 0
    assert revoice.octave(12, 92) == 0 and revoice.octave(19, 92) == -12 and revoice.octave(-5, 150) == 12


def test_an_octave_set_by_the_user_is_kept(monkeypatch):
    monkeypatch.setattr(revoice, "voice_info", lambda v: {"f0": 103.0, "shift": -12})
    monkeypatch.setattr(singstyle, "notes", lambda x, sr: np.full(200, 57.2))
    assert revoice.song_fit("my-a", np.zeros((10, 2)), SR) is None


@pytest.mark.parametrize("st", [-4, -1, 3, 4])
def test_transpose(st):
    t = np.arange(SR * 3) / SR
    x = np.stack([0.2 * np.sin(2 * np.pi * 220 * t) + 0.1 * np.sin(2 * np.pi * 82.4 * t), 0.1 * np.sin(2 * np.pi * 220 * t)], 1).astype("float32")
    y = transpose(x, SR, st)
    assert y.shape == x.shape
    mid = y[SR // 2:-SR // 2]
    peak = np.argmax(np.abs(np.fft.rfft(mid[:, 0] * np.hanning(len(mid))))) * SR / len(mid)
    assert abs(12 * np.log2(peak / 220) - st) < 0.1
    level = mid.std(0) / x[SR // 2:-SR // 2].std(0)
    assert np.all(np.abs(level - 1) < 0.05)                 # as loud as before, left and right


def test_attacks_stay_in_time():
    x = np.zeros((SR * 3, 2), "float32")
    for k in range(1, 6):
        i, n = k * SR // 2, SR // 3
        x[i:i + n] += (0.4 * np.exp(-np.arange(n) / 4000) * np.sin(2 * np.pi * 300 * np.arange(n) / SR))[:, None].astype("float32")
    y = transpose(x, SR, 4)
    for k in range(1, 6):
        i = k * SR // 2
        first = np.argmax(np.abs(y[i - 4000:i + 4000, 0]) > 0.12) - 4000
        assert abs(first) < 0.012 * SR


def test_a_new_song_is_moved_with_its_drums_kept(tmp_path, monkeypatch):
    import soundfile as sf
    from services import transpose as tr
    p = tmp_path / "s.wav"
    sf.write(str(p), np.zeros((SR, 2)), SR)
    hits, music, got = np.full((SR, 2), 0.25, "float32"), np.full((SR, 2), 0.35, "float32"), {}

    def separate(path, drums=None):
        if drums is not None:
            drums.append(hits)
        return np.full((SR, 2), 0.1, "float32"), music, SR

    def change(voice, src, out, steps, report, cancelled, move=None, singing=False):
        got["move"] = (move, singing)
        sf.write(out, np.zeros(SR), SR)
    monkeypatch.setattr(revoice, "problem_with", lambda v: None)
    monkeypatch.setattr(revoice, "separate", separate)
    monkeypatch.setattr(revoice, "separate_cached", separate)
    monkeypatch.setattr(revoice, "change", change)
    monkeypatch.setattr(revoice, "rap_shift", lambda *a: None)
    monkeypatch.setattr(revoice, "song_fit", lambda *a: (4, -8))
    monkeypatch.setattr(revoice, "mix", lambda music, *a: music)
    monkeypatch.setattr(tr, "transpose", lambda x, sr, st: x * 0 + st / 10 + float(x.mean()))
    revoice.revoice(str(p), "my-a", new_song=True)
    assert got["move"] == (-8, True)
    assert abs(sf.read(str(p))[0].mean() - (0.4 + 0.1 + 0.25)) < 1e-3
    revoice.revoice(str(p), "my-a")                         # a finished song stays as it is
    assert got["move"] == (None, False) and abs(sf.read(str(p))[0].mean() - 0.35) < 1e-3
