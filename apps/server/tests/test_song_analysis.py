"""What the Remix page finds out about a song (services/song_analysis.py)."""
import numpy as np
import pytest

from services import beats, club_remix, song_analysis as sa


def test_every_remix_style_has_its_words():
    w = sa.words()
    assert set(club_remix.STYLES) <= set(map(str, w["genres"])) and w["genre"].shape == (len(w["genres"]), 512)
    assert np.allclose(np.linalg.norm(w["genre"], axis=1), 1, atol=0.01)


def test_a_song_that_sounds_like_a_genre_is_called_so():
    w = sa.words()
    k = list(map(str, w["genres"])).index("techno")
    d = sa.describe(w["genre"][k])
    assert d["genres"][0] == "techno" == d["styles"][0] and len(d["genres"]) == 3 and set(d["styles"]) == set(club_remix.STYLES)


def test_without_the_models_the_rest_is_still_found(tmp_path, monkeypatch):
    pytest.importorskip("librosa")
    sf = pytest.importorskip("soundfile")
    monkeypatch.setattr(beats, "ensure", lambda *a, **k: None)
    monkeypatch.setattr(beats, "track", lambda *a: {"bpm": 124.02})
    monkeypatch.setattr(sa, "ensure", lambda *a: None)
    monkeypatch.setattr(club_remix, "key_name", lambda *a: "D minor")
    sf.write(tmp_path / "a.wav", np.random.default_rng(1).normal(0, 0.1, 44100 * 6), 44100)
    f = sa.analyze_song(str(tmp_path / "a.wav"))
    assert f["bpm"] == 124.0 and f["key"] == "D minor" and f["seconds"] == 6.0 and 2000 < len(f["wave"]) <= 2400 and max(f["wave"]) == 1 and "genres" not in f
    sf.write(tmp_path / "b.wav", np.zeros(44100), 44100)
    with pytest.raises(ValueError, match="too short"):
        sa.analyze_song(str(tmp_path / "b.wav"))


def test_low_and_high_voices(monkeypatch):
    pytest.importorskip("librosa")
    t = np.arange(16000 * 9) / 16000
    tone = lambda f: np.repeat(sum(0.2 / k * np.sin(2 * np.pi * f * k * t) for k in (1, 2, 3))[:, None], 2, 1).astype(np.float32)  # noqa: E731
    low, high = tone(115), tone(300)
    assert sa.voice_kind(low, low * 0.5, 16000) == "low" and sa.voice_kind(high, high * 0.5, 16000) == "high"
    assert sa.voice_kind(low * 0, low, 16000) == "none"


def test_the_vocals_are_separated_once(tmp_path, monkeypatch):
    sf = pytest.importorskip("soundfile")
    from services import revoice
    monkeypatch.setattr(revoice, "CACHE", tmp_path / "cache")
    monkeypatch.delenv("AMS_SEP_PYTHON", raising=False)
    asked = []
    x = np.full((4410, 2), 0.1, np.float32)
    monkeypatch.setattr(revoice, "separate", lambda p: asked.append(p) or (x, x, 44100))
    sf.write(tmp_path / "s.wav", x, 44100)
    for _ in range(2):
        v, m, sr = club_remix.separate(str(tmp_path / "s.wav"))
    assert len(asked) == 1 and sr == 44100 and np.allclose(v, 0.1)


def test_the_wave_form_of_a_loud_song_shows_its_parts():
    t = np.arange(44100 * 60) / 44100
    x = np.clip(np.sin(2 * np.pi * 55 * t) * np.where(t < 30, 1.2, 8), -1, 1)         # both halves touch the top, the second one is louder
    w = sa.outline(x)
    assert max(w) == 1 and np.mean(w[: len(w) // 2]) < 0.9 * np.mean(w[len(w) // 2:])
