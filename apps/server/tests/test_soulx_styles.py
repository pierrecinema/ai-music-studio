"""the built-in singer's styles: note shaping and pitch curves (no model needed)"""
import numpy as np
from services import soulx

NOTES = [{"pitch": 64, "start": 0.3, "end": 0.9, "lyric": "hello"}, {"pitch": 67, "start": 1.0, "end": 2.2, "lyric": "world"}]


def _f0(style):
    segs, unknown = soulx.segments(NOTES, "en", style=style)
    assert not unknown and len(segs) == 1
    return np.array([float(x) for x in segs[0]["f0"].split()])


def test_every_style_follows_the_notes():
    for st in soulx.STYLES:
        f = _f0(st)
        midi = 69 + 12 * np.log2(f[f > 0] / 440)
        assert abs(np.median(midi) - 67) < 1.6, st


def test_legato_and_short_notes():
    assert soulx.shape_notes(NOTES, "ballad")[0]["end"] == 1.0          # the gap is filled
    assert soulx.shape_notes(NOTES, "rock")[1]["end"] < 2.2             # rock cuts long notes short


def test_ballad_has_more_vibrato_than_rock():
    def wobble(st):
        f = _f0(st); seg = f[int(1.5 / soulx.HOP):int(1.85 / soulx.HOP)]   # inside the long note, before any fall-off
        return np.std(69 + 12 * np.log2(seg / 440))
    assert wobble("ballad") > wobble("rock")


def test_voices_are_packaged():
    vs = soulx.voices()
    assert len(vs) >= 39 and all(v["kind"] in ("clear", "vibrato", "power") for v in vs)
    assert all((soulx.VOICES / v["id"] / "prompt.wav").exists() for v in vs)


def _song(*pitches):
    """one phrase for each pitch"""
    notes = [{"pitch": p, "start": 2.0 * i, "end": 2.0 * i + 1, "lyric": "la"} for i, p in enumerate(pitches)]
    segs, _ = soulx.segments(notes, "en")
    assert len(segs) == len(pitches)
    return segs


def _voice(pitch):
    return {"f0": " ".join([f"{440 * 2 ** ((pitch - 69) / 12):.1f}"] * 50 + ["0.0"] * 10)}


def test_the_singer_stays_in_key():
    """#223: the voice is moved by whole octaves only, and the whole song by the same value"""
    assert soulx.song_shift(_voice(61), _song(60, 62)) == 0
    assert soulx.song_shift(_voice(64), _song(59, 60, 62)) == 0          # was +4
    assert soulx.song_shift(_voice(69), _song(58, 60, 61)) == 12
    assert soulx.song_shift(_voice(50), _song(64, 65, 67)) == -12
    assert soulx.song_shift(_voice(64), _song(59, 60, 62), rap=True) == 4     # rap has no key
    assert soulx.song_shift({}, _song(60)) == 0
