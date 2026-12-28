"""The instruments of a style (services/club_keys.py): chords found, chords played, and the finished remix with them."""
import numpy as np
import pytest

pytest.importorskip("librosa")
pytest.importorskip("scipy")
from services import club_arrange as ca  # noqa: E402
from services import club_drums, club_keys as ck, club_remix as cr  # noqa: E402

SR, BAR = 22050, 2.0


def _tone(hz, seconds, sr=SR):
    return 0.1 * sum(np.sin(2 * np.pi * f * np.arange(int(seconds * sr)) / sr) for f in hz).astype(np.float32)[:, None].repeat(2, 1)


def test_the_chords_of_the_song_are_found():
    am, f = (220.0, 261.63, 329.63), (174.61, 220.0, 261.63)
    music = np.concatenate([_tone(am, 4 * BAR), _tone(f, 4 * BAR), _tone(am, 4 * BAR)])
    assert ck.chords(music, SR, BAR, 12, "A minor") == [(9, "minor")] * 4 + [(5, "major")] * 4 + [(9, "minor")] * 4
    assert len(ck.chords(music, SR, BAR, 20)) == 20                       # longer than the song: no error


def test_every_style_has_its_instruments():
    assert set(ck.PLAYED) == set(cr.STYLES) == set(club_drums.KITS)
    plan = [{"part": "break", "at": 0, "bars": 1, "song": [0]}, {"part": "drop", "at": 1, "bars": 1, "song": [0]}]
    for style in ck.PLAYED:
        x = ck.play(style, plan, [(2, "minor")], BAR, SR)
        n = len(x) // 2
        assert len(x) == int(2 * BAR * SR) and np.isfinite(x).all() and x[n:].std() > 0.01, style
        low = lambda y: (np.abs(np.fft.rfft(y.mean(1)))[: int(100 * len(y) / SR)] ** 2).sum()  # noqa: E731
        assert low(x[:n]) < 0.1 * low(x[n:]), style                       # no bass in the break


def test_the_break_has_no_drums_and_no_bass():
    t = np.arange(int(16 * BAR * SR)) / SR
    music = (0.5 * np.sin(2 * np.pi * 50 * t) + 0.1 * np.sin(2 * np.pi * 440 * t)).astype(np.float32)[:, None].repeat(2, 1)
    plan = [{"part": "drop", "at": 0, "bars": 4, "song": [0]}, {"part": "break", "at": 4, "bars": 4, "song": [0]},
            {"part": "build", "at": 8, "bars": 4, "song": [0]}, {"part": "drop", "at": 12, "bars": 4, "song": [0]}]
    y = ca.shape(music, SR, BAR, plan)
    part = lambda k: y[int((k + 0.5) * BAR * SR):int((k + 2.5) * BAR * SR)].std()  # noqa: E731
    assert part(5) < 0.35 * part(1) and np.array_equal(y[: int(4 * BAR * SR)], music[: int(4 * BAR * SR)])
    assert np.abs(y[int(11.8 * BAR * SR):int(12 * BAR * SR)]).max() < 0.05      # the silence before the drop
    assert np.array_equal(y[int(12 * BAR * SR):], music[int(12 * BAR * SR):])


def test_the_instruments_step_back_when_the_music_has_notes(tmp_path):
    sf = pytest.importorskip("soundfile")
    plan = {"tempo": 120, "pump": True, "keys": str(tmp_path / "k.flac"), "plan": [{"part": "drop", "at": 0, "bars": 16, "song": [0]}]}
    sf.write(plan["keys"], _tone((293.66, 349.23, 440.0), 16 * BAR, 44100), 44100)
    noise = np.random.default_rng(1).normal(0, 0.05, (int(16 * BAR * 44100), 2)).astype(np.float32)
    notes = _tone((293.66, 349.23, 440.0, 587.33), 16 * BAR, 44100)
    share = [cr._presence(cr.instruments(m, 44100, plan), 44100) / cr._presence(m, 44100) for m in (noise, notes)]
    assert share[0] == pytest.approx(2.2, rel=0.05) and share[1] == pytest.approx(1.0, rel=0.05)
