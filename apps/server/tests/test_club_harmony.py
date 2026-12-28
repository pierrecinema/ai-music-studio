import numpy as np
import pytest

pytest.importorskip("librosa")

from services import club_harmony as h  # noqa: E402

SR, BAR = 22050, 2.0
CHORDS = {"Dm": (62, 65, 69), "F": (65, 69, 72), "C": (60, 64, 67), "Bb": (58, 62, 65)}


def song(names):
    t = np.arange(int(BAR * SR)) / SR
    y = np.concatenate([sum(np.sin(2 * np.pi * 440 * 2 ** ((n - 69) / 12) * t) for n in CHORDS[k]) for k in names]).astype(np.float32) * 0.1
    return np.stack([y, y], 1)


PLAN = [{"part": "intro", "at": 0, "bars": 4}, {"part": "drop", "at": 4, "bars": 8}]


def test_the_bars_whose_chords_fit_are_played():
    wanted = song(["Dm"] * 4 + ["Dm", "Bb", "F", "C"] * 2)
    music = song(["Dm"] * 4 + ["C", "F", "Bb", "Dm"] + ["Dm", "Bb", "F", "C"])
    out, fit = h.follow(music, SR, 120, PLAN, None, (wanted, SR))
    assert len(out) == len(music) and fit > 0.5
    heard, asked = h.tones(out, SR, BAR, 12), h.tones(wanted, SR, BAR, 12)
    assert [int(a.sum(0).argmax()) for a in heard[4:]] == [int(a.sum(0).argmax()) for a in asked[4:]]


def test_music_that_fits_stays_as_it_is():
    music = song(["Dm"] * 4 + ["Dm", "Bb", "F", "C"] * 2)
    out, fit = h.follow(music, SR, 120, PLAN, None, (music, SR))
    assert np.array_equal(out, music) and fit > 0.9


def test_a_part_takes_only_bars_of_its_own_and_cuts_at_even_bars():
    fit = np.random.default_rng(1).uniform(-1, 1, (12, 12))
    bars = h.order(fit, PLAN)
    assert set(bars[:4]) <= set(range(4)) and set(bars[4:]) <= set(range(4, 12))
    assert all(bars[k] == bars[k - 1] + 1 for k in range(1, 12, 2))


def test_there_is_no_gap_or_click_where_two_pieces_meet():
    t = np.arange(int(12 * BAR * SR)) / SR
    x = np.sin(2 * np.pi * 100 * t).astype(np.float32)[:, None].repeat(2, 1)
    out = h.play(x, SR, BAR, np.array([0, 1, 0, 1, 6, 7, 8, 9, 6, 7, 8, 9]))
    assert np.abs(np.diff(out[:, 0])).max() < 0.2 and np.abs(out[int(4 * BAR * SR) - 300:int(4 * BAR * SR) + 300]).max() > 0.8
