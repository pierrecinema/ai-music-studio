"""The tempo of a song whose kick moves by half a beat in the middle (songs made by a model can do that)."""
import pytest

np = pytest.importorskip("numpy")
sf = pytest.importorskip("soundfile")
pytest.importorskip("librosa")
from services import samples  # noqa: E402


@pytest.mark.parametrize("jump", [0.0, 0.5])
def test_the_tempo_survives_a_jump_of_half_a_beat(tmp_path, jump):
    sr, bpm, secs = 22050, 128.0, 60
    y = np.zeros(sr * (secs + 1), dtype="float32")
    t = np.arange(int(0.18 * sr)) / sr
    kick = (np.sin(2 * np.pi * (50 * t + 4 * (1 - np.exp(-t * 40)))) * np.exp(-t * 18)).astype("float32")
    for k in range(int(secs * bpm / 60) - 1):
        at = int((k + (jump if k >= 64 else 0)) * 60 / bpm * sr)
        y[at:at + len(kick)] += kick
    sf.write(tmp_path / "a.wav", y * 0.8, sr)
    assert abs(samples.analyze(str(tmp_path / "a.wav"))["bpm"] - bpm) < 0.05
