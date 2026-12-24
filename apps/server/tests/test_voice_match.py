"""The music model gets a singer that is near the own voice."""
import pytest

from services import revoice


@pytest.mark.parametrize("gender,f0,word", [("male", 95, "deep"), ("male", 120, ""), ("male", 150, "high"),
                                            ("female", 170, "low"), ("female", 200, ""), ("female", 240, "high"),
                                            ("male", 0, ""), ("", 120, "")])
def test_words_for_a_voice(monkeypatch, gender, f0, word):
    monkeypatch.setattr(revoice, "voice_info", lambda v: {"gender": gender, "f0": f0})
    assert revoice.voice_words("my-x") == word


def test_the_prompt_asks_for_a_near_singer(monkeypatch):
    from api.routes.music_gen import GenerateMusicRequest, _compose_prompt
    monkeypatch.setattr(revoice, "voice_info", lambda v: {"gender": "male", "f0": 95})
    base = dict(prompt="rap", lyrics="hello", voice="male")
    assert "deep bass-baritone male vocals, low register" in _compose_prompt(GenerateMusicRequest(**base, singer_voice="my-x"))
    assert "deep" not in _compose_prompt(GenerateMusicRequest(**base))


def test_an_older_voice_gets_its_pitch(tmp_path, monkeypatch):
    import json

    import numpy as np
    import soundfile as sf
    t = np.arange(44100 * 4) / 44100
    x = sum(np.sin(2 * np.pi * 97 * k * t) / k for k in range(1, 12)) * 0.2
    sf.write(str(tmp_path / "prompt.wav"), x.astype("float32"), 44100)
    (tmp_path / "voice.json").write_text(json.dumps({"name": "x", "own": True, "gender": "male"}))
    monkeypatch.setattr(revoice.soulx, "voice_dir", lambda v: tmp_path)
    assert revoice.voice_words("my-x") == "deep"
    assert 90 < json.loads((tmp_path / "voice.json").read_text())["f0"] < 104
