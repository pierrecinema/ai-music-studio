"""Rapped or sung: a sung voice stays in key, a rapped one is moved to the user's own height."""
import numpy as np

from services import revoice, singstyle as s

SR = 22050


def voice(midi: np.ndarray) -> np.ndarray:
    """a voice-like tone that follows `midi` (one value per 20 ms)"""
    f = 440 * 2 ** ((np.repeat(midi, int(SR * 0.02)) - 69) / 12)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return sum(0.3 / k * np.sin(k * ph) for k in (1, 2, 3)).astype(np.float32)


def sung(seconds: int, base: float = 50) -> np.ndarray:
    steps = np.random.default_rng(1).choice([0, 2, 4, 5, 7, 9], seconds * 2)
    return np.repeat(base + steps, 25).astype(float)


def rapped(seconds: int, base: float = 50) -> np.ndarray:
    n, t = seconds * 50, np.arange(seconds * 50) * 0.02
    return base + 2.3 * np.sin(2 * np.pi * 1.7 * t) + 1.1 * np.sin(2 * np.pi * 0.61 * t) + np.zeros(n)


def test_pitch_is_measured():
    m = s.notes(voice(np.full(200, 50.0)), SR)
    assert abs(np.median(m[m > 0]) - 50) < 0.1


def test_sung_rapped_and_a_rap_with_a_sung_hook():
    assert not s.sounds_rapped(s.notes(voice(sung(30)), SR))
    assert s.sounds_rapped(s.notes(voice(rapped(30)), SR))
    assert not s.sounds_rapped(s.notes(voice(np.concatenate([rapped(30), sung(12)])), SR))
    assert not s.sounds_rapped(np.zeros(0))


def test_the_prompt_has_to_say_rap():
    assert s.says_rap("90s West Coast Hip-Hop, male") and s.says_rap("swiss german rap") and s.says_rap("boom bap")
    assert not s.says_rap("soul ballad, grapes, strapping drums") and not s.says_rap("pop, no rap")


def test_only_rap_is_moved_to_the_own_height(monkeypatch):
    monkeypatch.setattr(revoice, "voice_info", lambda v: {"f0": 103.0} if v == "my-a" else {})      # MIDI 43.9
    rap, song = voice(rapped(30)), voice(sung(30))
    assert revoice.rap_shift("my-a", rap, SR, "swiss german rap") == -6
    assert revoice.rap_shift("my-a", rap, SR, "rock ballad") is None
    assert revoice.rap_shift("my-a", song, SR, "rap with sung hook") is None
    assert revoice.rap_shift("built-in", rap, SR, "rap") is None


COUNT = "[Build-Up]\nTen!\nNine!\nEight!\nSeven!\nSix!\nFive!\nFour!\nThree!\nTwo!\nOne!\n[Drop]\nBang!\nHappy new year!"


def test_called_out_in_the_words():
    for w in ("deep male voice shouting a countdown", "spoken word", "a man counting down", "yelled vocals", "gesprochene Ansage", "stadium announcer"):
        assert s.says_called(w), w
    for w in ("funk with talk box", "swing with a shout chorus", "rock ballad, no shouting", "ohne gesprochene ansage", "pop, account of love", "soul"):
        assert not s.says_called(w), w


def test_a_countdown_in_the_lyrics():
    assert s.counts_down(COUNT) and s.counts_down("10 9 8 7 6 5 4 3 2 1 Bang")
    assert s.counts_down("zehn, neun, acht, sieben, sechs, fünf, vier, drei, zwei, eins!") and s.counts_down("cinq quatre trois deux un")
    assert not s.counts_down("") and not s.counts_down("One two three four, let's go") and not s.counts_down("Three two one, go!")
    assert not s.counts_down("Five four three two one\nI saw you standing in the rain last night and all I wanted was to hold you close again")


def test_a_called_voice_is_moved_as_far_as_an_octave(monkeypatch):
    monkeypatch.setattr(revoice, "voice_info", lambda v: {"f0": 93.0})                             # MIDI 42.1
    high, count, song = voice(rapped(30, 62)), voice(rapped(2, 62)), voice(sung(30, 60))
    assert revoice.rap_shift("my-a", high, SR, "tech house, male voice shouting") == -12
    assert revoice.rap_shift("my-a", high, SR, "tech house", COUNT) == -12
    assert revoice.rap_shift("my-a", high, SR, "swiss german rap") is None and revoice.rap_shift("my-a", high, SR, "tech house") is None
    quiet = np.concatenate([count[: int(SR * 1.2)], np.zeros(SR * 10, np.float32)])                # a countdown has little voice
    assert revoice.rap_shift("my-a", quiet, SR, "tech house", COUNT) == -12
    assert revoice.rap_shift("my-a", song, SR, "stadium rock with shouted parts") is None          # it is sung: it stays in key
    assert revoice.rap_shift("my-a", voice(rapped(30, 45)), SR, "spoken word") == -3


def test_the_move_replaces_the_octave(monkeypatch):
    got = []
    monkeypatch.setattr(revoice, "online_id", lambda v: "")
    monkeypatch.setattr(revoice, "voice_shift", lambda v: 0)
    monkeypatch.setattr(revoice, "auto_shift", lambda a, b: -12)
    monkeypatch.setattr(revoice.soulx, "voice_dir", lambda v: __import__("pathlib").Path("x"))
    monkeypatch.setattr(revoice.converter, "convert", lambda *a: got.append(a[-2:]))
    kind = {"song": True, "rap": False}
    monkeypatch.setattr(revoice, "is_sung", lambda f: kind[f])
    revoice.change("my-a", "rap", "b", 10, None, None, -6)
    revoice.change("my-a", "rap", "b", 10, None, None)
    revoice.change("my-a", "song", "b", 10, None, None)            # singing: the training works at half strength
    assert got == [(-6, 1.0), (-12, 1.0), (-12, 0.5)]


def test_what_is_sung(tmp_path):
    import soundfile as sf
    for name, x in (("rap", rapped(30)), ("song", sung(30))):
        sf.write(str(tmp_path / f"{name}.wav"), voice(x), SR)
    assert revoice.is_sung(str(tmp_path / "song.wav")) and not revoice.is_sung(str(tmp_path / "rap.wav"))
