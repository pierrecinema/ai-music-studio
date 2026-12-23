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
    assert "deep male vocals" in _compose_prompt(GenerateMusicRequest(**base, singer_voice="my-x"))
    assert "deep" not in _compose_prompt(GenerateMusicRequest(**base))
