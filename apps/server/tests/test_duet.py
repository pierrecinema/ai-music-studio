"""services/duet.py: a man and a woman in one song."""
import numpy as np
import pytest

from services import duet, revoice, singstyle
from services.lyric_tags import convert

LYRICS = "[Intro]\n(ooh)\n\n[Verse 1]\nSilver trains\n\n[Chorus]\nCarry me\n\n[Verse 2 - Female]\nMorning coffee\n\n[Chorus: big]\nCarry me"
NAMES = ["Verse 1", "Chorus", "Verse 2 - Female", "Chorus: big"]
SEX = {"a": "male", "b": "female", "c": ""}.get


def test_who_sings_a_part():
    assert duet.team("a+model:female") == ["a", ""] and duet.team("model:male+model:female") == [""] and duet.team("") == [""]
    assert duet.voices(["", "b+a", "model:male"], "a") == ["a", "b"]
    assert [duet.said(x) for x in ("Verse 2 - Female", "Verse 1: Male Vocal", "Chorus - Both", "Male and female", "Romance", "Chorus")] == [
        "female", "male", "both", "both", "", ""]


def test_how_the_music_model_sings_it():
    model = ["model:male", "model:male+model:female", "model:female", "model:male+model:female"]
    assert duet.singers(NAMES, model, "", SEX) == ["male", "both", "female", "both"]
    # changed voices: by their sex; together: one singer, so that it can be changed; with the model's own singer: that one
    assert duet.singers(NAMES, ["a", "a+b", "b", "a+model:female"], "a", SEX) == ["male", "female", "female", "female"]
    assert duet.singers(NAMES, [], "", SEX) == ["", "", "female", ""]                     # only what the lyrics say
    assert duet.singers(NAMES, [], "a", SEX) == ["male"] * 4                              # one voice sings everything
    assert duet.is_duet(["male", "female"]) and duet.is_duet(["both"]) and not duet.is_duet(["male", "", "male"])


def test_the_tags_reach_the_model():
    text = duet.tagged(LYRICS, ["male", "both", "female", "both"])
    assert [x for x in text.splitlines() if x.startswith("[")] == ["[Intro]", "[Verse 1 - Male]", "[Chorus - Both]", "[Verse 2 - Female]", "[Chorus: big - Both]"]
    out, hints = convert(text)
    assert [x for x in out.splitlines() if x.startswith("[")] == ["[Intro]", "[Verse 1 - Male]", "[Chorus - Both]", "[Verse 2 - Female]", "[Chorus - Both]"]
    assert not [h for h in hints if "male" in h.split()]
    assert convert("[Verse 2: Female Vocal]\nla")[0] == "[Verse 2 - Female]\nla" and convert("[Verse 2: Female Vocal]\nla")[1] == []
    rap = "[Verse 1 - Male Rap]\nla\n[Chorus - Female]\nlo\n[Bridge: Female Rapper]\nli"
    assert convert(rap)[0] == "[Verse 1 - Male Rap]\nla\n[Chorus - Female]\nlo\n[Bridge - Female Rap]\nli"
    assert duet.tagged(rap, ["male", "female", "female"]).splitlines()[::2] == ["[Verse 1 - Male Rap]", "[Chorus - Female]", "[Bridge - Female Rap]"]
    assert duet.tagged("la la\n[Female vocals]\nhey", ["", "male"]) == "la la\n[Male]\nhey"


def test_the_request():
    from api.routes import music_gen as m
    r = m.GenerateMusicRequest(prompt="pop", lyrics=LYRICS, voice="duet", singer_parts=["model:male", "model:male+model:female", "model:female", "model:female"])
    assert "duet, male and female lead vocals trading verses, both singing together" in m._compose_prompt(r)
    assert "[Verse 1 - Male]" in m._ace_lyrics(r) and m._lead(r) == ""
    # voices of a man and a woman make a duet without the switch
    r = m.GenerateMusicRequest(prompt="pop", lyrics=LYRICS, voice="duet", singer_voice="x", singer_partner="y", singer_parts=["x", "x+y", "y", "y"])
    old = revoice.voice_gender
    revoice.voice_gender = lambda v: ""                                               # online voices that say nothing about themselves
    try:
        assert m._singers(r) == ["male", "female", "female", "female"]
        assert "both singing" not in m._compose_prompt(r) and "duet" in m._compose_prompt(r)
    finally:
        revoice.voice_gender = old
    r = m.GenerateMusicRequest(prompt="pop", lyrics="[Verse 1]\nla\n[Verse 2]\nlo", voice="male")
    one = m.GenerateMusicRequest(prompt="pop", lyrics=LYRICS, singer_voice="nobody")       # one voice sings it all: no second singer
    assert "Female" not in m._ace_lyrics(one) and "- Female" in m._ace_lyrics(m.GenerateMusicRequest(prompt="pop", lyrics=LYRICS))
    assert "male vocals" in m._compose_prompt(r) and "duet" not in m._compose_prompt(r) and m._ace_lyrics(r) == r.lyrics


def test_a_voice_gets_singing_in_its_range(monkeypatch):
    info = {"man": {"gender": "male"}, "woman": {"gender": "female"}, "mine": {"gender": "female", "f0": 190}}
    monkeypatch.setattr(revoice, "voice_info", lambda v: info[v])
    hz = {"now": 150.0}
    monkeypatch.setattr(singstyle, "notes", lambda x, sr: np.full(400, 69 + 12 * np.log2(hz["now"] / 440)))
    x = np.zeros(10)
    assert revoice.sex_shift("woman", x, 1) == 12 and revoice.sex_shift("man", x, 1) is None and revoice.sex_shift("mine", x, 1) is None
    hz["now"] = 320.0
    assert revoice.sex_shift("man", x, 1) == -12 and revoice.sex_shift("woman", x, 1) is None
    hz["now"] = 130.0                                                                 # rap: no octave, the usual height of a woman
    monkeypatch.setattr(singstyle, "sounds_rapped", lambda m, least=100: True)
    assert revoice.sex_shift("woman", x, 1, "90s rap") == 7 and revoice.sex_shift("man", x, 1, "90s rap") is None


def test_together_an_octave_apart(monkeypatch):
    info = {"man": {"gender": "male", "f0": 110}, "woman": {"gender": "female", "f0": 151}, "el": {"gender": "female"}, "x": {}}
    monkeypatch.setattr(revoice, "voice_info", lambda v: info[v])
    hz = {"now": 300.0}
    monkeypatch.setattr(singstyle, "notes", lambda x, sr: np.full(400, 69 + 12 * np.log2(hz["now"] / 440)))
    x = np.zeros(10)
    assert [revoice.together_shift(g, x, 1) for g in ("male", "female", "")] == [-12, 0, None]
    assert revoice.duet_shift("woman", "female", x, 1) == 0 and revoice.duet_shift("man", "male", x, 1) is None and revoice.duet_shift("el", "female", x, 1) is None
    hz["now"] = 150.0
    assert [revoice.together_shift(g, x, 1) for g in ("male", "female", "")] == [0, 12, None]
    assert revoice.duet_shift("woman", "female", x, 1) == 12


def test_alone_and_together_get_their_own_height(monkeypatch):
    import soundfile as sf
    sr = 22050
    sex = {"man": "male", "woman": "female"}
    monkeypatch.setattr(revoice, "voice_info", lambda v: {"gender": sex[v] if v == "man" else "", "f0": 120 if v == "man" else 180})
    monkeypatch.setattr(revoice, "voice_name", lambda v: v)
    monkeypatch.setattr(revoice, "rap_shift", lambda v, x, s, *a: -5 if v == "man" else None)        # he raps alone
    monkeypatch.setattr(revoice, "_sung_hz", lambda x, s: 300.0)
    calls = []

    def change(voice, source, out, steps, report, cancelled, move=None, singing=False):
        x, s = sf.read(source, dtype="float32", always_2d=True)
        calls.append((voice, round(len(x) / s), move, singing))
        sf.write(out, x, s)
    monkeypatch.setattr(revoice, "change", change)
    v = np.repeat(0.2 * np.sin(2 * np.pi * 300 * np.arange(30 * sr) / sr)[:, None], 2, 1).astype(np.float32)
    out = revoice.sing_parts(v, v * 0, sr, [(0, 10, "man"), (10, 20, "woman"), (20, 30, "man+woman")], 10, words="rap", sex=sex)
    assert [(a, c, d) for a, _, c, d in calls] == [("man", -5, False), ("woman", 0, True), ("man", -12, True), ("woman", 0, True)]
    assert all(10 <= b <= 12 for _, b, _, _ in calls) and len(out) == len(v)


def test_together_is_as_loud_as_alone(monkeypatch):
    import soundfile as sf
    sr = 22050
    t = np.arange(30 * sr) / sr
    vocals = np.repeat(0.2 * np.sin(2 * np.pi * 400 * t)[:, None], 2, 1).astype(np.float32)

    def change(voice, source, out, steps, report, cancelled, move=None, singing=False):
        x, s = sf.read(source, dtype="float32", always_2d=True)
        sf.write(out, 0.2 * np.sin(2 * np.pi * (250 if voice == "a" else 700) * np.arange(len(x)) / s).astype(np.float32) * (np.abs(x).max(1) > 0), s)
    monkeypatch.setattr(revoice, "change", change)
    for f in ("rap_shift", "sex_shift"):
        monkeypatch.setattr(revoice, f, lambda *a, **k: None)
    monkeypatch.setattr(revoice, "voice_name", lambda v: v)
    monkeypatch.setattr(revoice, "voice_gender", lambda v: "")
    out = revoice.sing_parts(vocals, vocals * 0, sr, [(0, 10, "a"), (10, 20, "a+b"), (20, 30, "a+model:female")], 10)

    def tones(a, b):
        y = out[a * sr:b * sr].mean(1)
        f = np.abs(np.fft.rfft(y * np.hanning(len(y)))) / len(y) * 4
        return [round(float(f[int(h * len(y) / sr) - 3:int(h * len(y) / sr) + 4].max()), 2) for h in (250, 700, 400)]
    alone, both, half = tones(2, 8), tones(12, 18), tones(22, 28)
    assert alone[0] > 0.15 and alone[1] < 0.01 and alone[2] < 0.01
    assert both[0] == pytest.approx(both[1], abs=0.03) and both[2] < 0.01
    assert half[0] > 0.1 and half[2] > 0.1 and half[1] < 0.01
    level = [float(np.sqrt((out[a * sr:b * sr] ** 2).mean())) for a, b in ((2, 8), (12, 18), (22, 28))]
    assert max(level) / min(level) < 1.3
