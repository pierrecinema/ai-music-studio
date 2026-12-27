"""The app's own drums for club remixes (services/club_drums.py)."""
import numpy as np
import pytest

pytest.importorskip("scipy")
from services import club_drums as cd  # noqa: E402


@pytest.mark.parametrize("style", list(cd.KITS))
def test_every_style_plays_on_the_grid(style):
    y, kicks = cd.render(style, 120, [True] * 8)
    assert len(y) == 8 * 2 * 44100 and np.isfinite(y).all() and np.abs(y).max() > 0.3
    assert kicks[0] == 0.0 and all(abs(k / 0.125 - round(k / 0.125)) < 0.3 for k in kicks)       # on a 16th, swing at most
    first = int(np.argmax(np.abs(y[:4410, 0]) > 0.1)) / 44100
    assert first < 0.005                                                  # the kick starts at once


def test_the_words_choose_the_drums():
    for words, name in (("dark Techno", "techno"), ("tech house", "tech house"), ("Drum & Bass", "drum and bass"), ("my reggaeton", "reggaeton"), ("lofi hip hop", "lofi hip hop"), ("", "house")):
        assert cd.kit_for(words) == name


def test_the_arrangement_has_an_intro_a_break_and_an_outro():
    p = cd.parts([False] * 4 + [True] * 16 + [False] * 8 + [True] * 16 + [False] * 4)
    assert p[:4] == ["intro"] * 4 and p[-4:] == ["outro"] * 4 and p[20:28] == ["break"] * 6 + ["build"] * 2 and p[28] == "main"
    assert "break" in cd.parts([True] * 64) and set(cd.parts([True] * 8)) == {"main"} and set(cd.parts([False] * 8)) == {"intro"}


def test_the_music_makes_room_for_the_kick():
    x = np.ones((44100, 2), np.float32)
    y = cd.duck(x, 44100, [0.5])
    assert y[int(0.505 * 44100), 0] < 0.5 and y[int(0.4 * 44100), 0] == pytest.approx(1, abs=0.01) and y[int(0.8 * 44100), 0] == pytest.approx(1, abs=0.01)
