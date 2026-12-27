"""A remix as a club version: tempo, layout of the vocals and the beat of the new music (services/club_remix.py)."""
import io

import numpy as np
import pytest

from services import club_remix as cr


def test_the_vocals_are_stretched_as_little_as_possible():
    assert cr.matching_tempo(130, 124) == 130
    assert cr.matching_tempo(174, 90) == 87             # drum and bass to hip hop: half time
    assert cr.matching_tempo(70, 140) == 140
    assert cr.bars_for(31, 124) == 16 and cr.bars_for(1, 124) == 8


def test_the_same_length_keeps_the_song_as_it_is():
    assert cr.layout([0, 1, 1, 0, 1, 1, 1, 1], 8) == list(range(8))
    assert cr.layout([1, 1, 1, 1, 1], 8) == [0, 1, 2, 3, 4, None, None, None]


def test_a_shorter_remix_takes_the_part_with_the_most_singing():
    sung = [0.0] * 8 + [1.0] * 12 + [0.2] * 20
    plan = cr.layout(sung, 16)
    assert len(plan) == 16 and plan[:4] == [None] * 4 and plan[4:] == list(range(8, 20))


def test_a_longer_remix_gets_room_and_keeps_every_bar():
    sung = [1.0] * 40
    sung[24:28] = [0.0] * 4
    plan = cr.layout(sung, 72)
    assert len(plan) == 72 and [b for b in plan if b is not None] == list(range(40))
    assert plan[:8] == [None] * 8 and plan[-8:] == [None] * 8
    assert cr.layout([1.0] * 16, 160).count(None) < 100                 # much longer: the singing comes again
    for want in range(8, 260, 4):
        for bars in (1, 3, 4, 9, 40, 97):
            assert len(cr.layout([1.0] * bars, want)) == want


def test_the_vocals_land_on_their_bars():
    sr, bar = 8000, 2.0
    x = np.zeros((sr * 20, 2), np.float32)
    for k in range(9):                                                   # a click at the start of every bar of the song
        x[int((0.5 + k * bar + 0.1) * sr)] = 1.0
    y = cr.lay_out(x, sr, 0.5, bar, [None] * 4 + [2, 3, 4, 5] + [None] * 4)
    assert len(y) == 12 * bar * sr
    hits = np.flatnonzero(y[:, 0] > 0.5) / sr
    assert np.allclose(hits[:4], [8.1, 10.1, 12.1, 14.1], atol=0.001)
    assert not y[: int(7.4 * sr)].any() and not y[int(16.5 * sr):].any()       # nothing outside the part but a beat before and after


def _kicks(late, drift=0.0, bpm=124, seconds=31, sr=44100):
    x = np.random.default_rng(1).normal(0, 0.01, (int(seconds * sr), 2))
    t = np.arange(int(0.2 * sr)) / sr
    kick = np.sin(2 * np.pi * 55 * t) * np.exp(-t * 18)
    for k in range(int(seconds * bpm / 60) - 1):
        a = int((k * 60 / bpm * (1 + drift) + late) * sr)
        if a >= 0:
            x[a:a + len(kick)] += kick[: max(0, len(x) - a), None]
            h = a + int(30 / bpm * sr)                                    # a louder hi-hat between the beats must not count
            x[h:h + 400] += np.random.default_rng(k).normal(0, 0.8, (400, 2))[: max(0, len(x) - h)]
    return x


@pytest.mark.parametrize("late", [0.0, 0.18, 0.4])
def test_the_vocals_find_the_kick_of_the_new_music(late):
    pytest.importorskip("scipy")
    beat = 60 / 124
    shift, held = cr.kick_phase(_kicks(late), 44100, 124)
    assert held and shift == pytest.approx((late + beat / 2) % beat - beat / 2, abs=0.012)


def test_music_that_does_not_keep_the_tempo_is_noticed():
    pytest.importorskip("scipy")
    assert not cr.kick_phase(_kicks(0.0, drift=0.01), 44100, 124)[1]
    assert not cr.kick_phase(np.zeros((44100, 2)), 44100, 124)[1]


def test_a_style_is_written_out_for_the_model():
    t = cr.style_text("dark Tech House, my own words")
    assert t.startswith("dark tech house, four-on-the-floor") and "my own words" in t and "dance floor" in t
    assert "dance floor" not in cr.style_text("lofi hip hop") and "dusty" in cr.style_text("lofi hip hop")
    assert cr.style_text("smooth jazz") == "smooth jazz"


def test_the_model_hears_a_kick_on_every_beat():
    pytest.importorskip("scipy")
    voice = np.zeros((44100 * 20, 2), np.float32)
    voice[44100 * 10:] = 0.1 * np.sin(2 * np.pi * 220 * np.arange(44100 * 10) / 44100)[:, None]
    shift, held = cr.kick_phase(cr.with_kick(voice, 44100, 124), 44100, 124)
    assert held and abs(shift) < 0.012
    assert cr.straight("dark techno") and cr.straight("") and not cr.straight("Drum and Bass, dark") and not cr.straight("lofi hip hop")


def test_a_style_is_described_once():
    pytest.importorskip("fastapi")
    from api.routes.music_gen import GenerateMusicRequest, _compose_prompt
    ask = lambda text, **k: _compose_prompt(GenerateMusicRequest(engine="ace-step-cpp", prompt=text, **k))  # noqa: E731
    assert ask("techno", remix_vocals="keep").lower().count("four-on-the-floor") == 1
    assert "dance floor" not in ask("techno") and "warehouse" in ask("techno")          # outside the Remix page as before
    assert "warehouse" in ask("industrial techno, rave", remix_vocals="keep")


def test_the_vocals_can_sing_in_another_key():
    pytest.importorskip("scipy")
    from services.master_export import ffmpeg_exe
    if not ffmpeg_exe():
        pytest.skip("no ffmpeg")
    t = np.arange(44100 * 3) / 44100
    x = (0.3 * np.sin(2 * np.pi * 220 * t + 1.5 * np.sin(2 * np.pi * 5.5 * t)))[:, None]      # a sung tone moves a little.repeat(2, 1).astype(np.float32)
    try:
        y = cr.stretch(x, 44100, 1.2, 3)
    except RuntimeError:
        pytest.skip("this ffmpeg has no rubberband")
    turns = np.diff(np.signbit(y[22050:-22050, 0])).sum() / 2 / ((len(y) - 44100) / 44100)
    assert len(y) == round(len(x) * 1.2) and turns == pytest.approx(220 * 2 ** (3 / 12), rel=0.01)


def _song(tmp_path, bpm=120, seconds=40):
    pytest.importorskip("scipy")
    sf = pytest.importorskip("soundfile")
    sr = 44100
    t = np.arange(sr * seconds) / sr
    voice = (0.3 * np.sin(2 * np.pi * 220 * t) * (np.sin(2 * np.pi * 2 * t) > 0))[:, None].repeat(2, 1).astype(np.float32)
    music = np.zeros_like(voice)
    for k in range(int(seconds * bpm / 60)):
        a = int(k * 60 / bpm * sr)
        music[a:a + 2000] += (0.6 * np.sin(2 * np.pi * 60 * np.arange(2000) / sr) * np.linspace(1, 0, 2000))[:, None].astype(np.float32)[: len(music) - a]
    p = tmp_path / "song.wav"
    sf.write(p, voice + music, sr)
    return str(p), (lambda path, report: (voice, music, sr))


@pytest.mark.parametrize("mode", ["keep", "none"])
def test_prepare_writes_the_song_at_the_new_tempo_and_length(tmp_path, monkeypatch, mode):
    sf = pytest.importorskip("soundfile")
    monkeypatch.setattr(cr, "key_name", lambda v, sr: "A minor")
    path, stems = _song(tmp_path)
    out = str(tmp_path / "out.wav")
    plan = cr.prepare(path, mode, 126, 30, out, stems=stems, grid={"bpm": 120.0, "downbeat": 0.0, "steady": True})
    assert plan["bpm"] == 126 and plan["bars"] == 16 and plan["seconds"] == pytest.approx(16 * 240 / 126, abs=0.01)
    assert sf.info(out).duration == pytest.approx(plan["seconds"], abs=0.01) and plan["key"] == ("A minor" if mode == "keep" else None)
    if mode == "keep":
        n = int(plan["seconds"] * 44100)
        sf.write(tmp_path / "m.wav", np.full((n, 2), 0.1, np.float32), 44100)
        assert cr.finish(str(tmp_path / "m.wav"), plan, log=lambda t: None) == cr.NOT_HELD      # music without a kick
        y, _ = sf.read(tmp_path / "m.wav")
        assert len(y) == n and y.std() > 0.02 and np.abs(y).max() < 1.0


def test_a_song_without_singing_cannot_keep_its_vocals(tmp_path):
    path, stems = _song(tmp_path)
    silent = lambda p, r: (np.zeros((44100 * 40, 2), np.float32), stems(p, r)[1], 44100)  # noqa: E731
    with pytest.raises(RuntimeError, match="no vocals to keep"):
        cr.prepare(path, "keep", 124, None, str(tmp_path / "o.wav"), stems=silent, grid={"bpm": 120.0, "downbeat": 0.0})


class _Answer(io.BytesIO):
    def __init__(self, data, status, length):
        super().__init__(data)
        self.status, self.headers = status, {"Content-Length": str(length)}


def test_the_model_download_goes_on_where_it_stopped(tmp_path):
    seen = []

    def half(req, timeout):
        return _Answer(b"abc", 200, 6)

    def rest(req, timeout):
        seen.append(req.get_header("Range"))
        return _Answer(b"def", 206, 3)
    with pytest.raises(RuntimeError, match="cut off"):
        cr.ensure_base(str(tmp_path), opener=half)
    path = cr.ensure_base(str(tmp_path), opener=rest)
    assert seen == ["bytes=3-"] and open(path, "rb").read() == b"abcdef"
    assert cr.ensure_base(str(tmp_path), opener=None) == path               # there already: nothing is loaded
