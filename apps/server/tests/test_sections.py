"""services/sections.py and revoice.revoice_parts: several voices in one song."""
import numpy as np
import pytest

from services import revoice, sections

LYRICS = """[Intro]
(ooh ooh)

[Verse 1]
Silver trains are leaving slowly
Every window holds a stranger

[Chorus]
Carry me over the water tonight
Carry me under the harbour light

[Verse 2]
Morning coffee, yellow curtains
Nobody remembers winter

[Chorus]
Carry me over the water tonight
Carry me under the harbour light
"""
V1 = [(2.0, 5.0, "Silver trains are leaving slowly"), (5.0, 9.0, "every window holds a danger")]
CH = ["Carry me over the water tonight", "carry me under the harbor light"]
V2 = ["Morning coffee, yellow curtain", "nobody remembers winter"]


def level(total: float, quiet: list[float]) -> np.ndarray:
    """loud singing with a pause of half a second around each time of `quiet`"""
    x = np.full(int(total / 0.02), 0.1)
    for q in quiet:
        x[int((q - 0.25) / 0.02):int((q + 0.25) / 0.02)] = 0.001
    return x


def test_parts_are_those_with_words():
    assert [p["name"] for p in sections.parts(LYRICS)] == ["Verse 1", "Chorus", "Verse 2", "Chorus"]
    assert sections.parts("la la\n[Bridge]\nhey")[0] == {"name": "", "text": "la la\n"}
    assert sections.parts("") == [] and sections.parts("[Intro]\n[Outro]") == []


def test_words_are_compared_without_accents_and_signs():
    assert sections.words_in("Don't (oh yeah) stop, Élan – Straße!") == ["dont", "stop", "elan", "strasse"]
    assert sections.words_in("夜空に") == ["夜", "空", "に"]


def test_the_parts_begin_at_the_pauses():
    heard = [*V1, (9.5, 13.0, CH[0]), (13.0, 17.0, CH[1]), (17.5, 21.0, V2[0]), (21.0, 25.0, V2[1]), (25.5, 29.0, CH[0]), (29.0, 33.0, CH[1])]
    found, sure = sections.find(LYRICS, heard, level(36, [9.25, 17.25, 25.25]), 36)
    assert [p["part"] for p in found] == [0, 1, 2, 3] and sure > 0.8
    assert found[0]["start"] == 0 and found[-1]["end"] == 36
    for p, want in zip(found[1:], (9.25, 17.25, 25.25)):
        assert p["start"] == pytest.approx(want, abs=0.25)
    assert all(a["end"] == b["start"] for a, b in zip(found, found[1:])) and all(p["sung"] for p in found)


def test_a_part_nobody_understood_is_between_its_neighbours():
    heard = [*V1, (9.5, 17.0, "mumbling something else entirely"), (17.5, 21.0, V2[0]), (21.0, 25.0, V2[1])]
    found, _ = sections.find(LYRICS, heard, level(26, [9.25, 17.25]), 26)
    assert [p["part"] for p in found][:3] == [0, 1, 2]
    assert found[1]["start"] == pytest.approx(9.25, abs=1.7) and found[2]["start"] == pytest.approx(17.25, abs=1.7)


def test_a_part_that_was_left_out_and_one_that_was_sung_again():
    # the first chorus comes twice, the second verse is missing
    heard = [*V1, (9.5, 13.0, CH[0]), (13.0, 17.0, CH[1]), (17.2, 21.0, CH[0]), (21.0, 25.0, CH[1])]
    found, _ = sections.find(LYRICS, heard, level(26, [9.25]), 26)
    assert 2 not in [p["part"] for p in found]
    # a verse once more at the end
    heard = [*V1, (9.5, 13.0, CH[0]), (13.0, 17.0, CH[1]), (17.5, 21.0, V2[0]), (21.0, 25.0, V2[1]),
             *[(a + 23.5, b + 23.5, t) for a, b, t in V1]]
    found, _ = sections.find(LYRICS, heard, level(33, [9.25, 17.25, 25.25]), 33)
    assert [p["part"] for p in found] == [0, 1, 2, 0]


def test_nothing_heard():
    assert sections.find(LYRICS, [], level(10, []), 10) == ([], 0.0)
    assert sections.find(LYRICS, [(0, 5, "xx yy zz")], level(10, []), 10) == ([], 0.0)


def test_turns():
    p = [{"part": k, "start": s, "end": e} for k, s, e in ((0, 0, 10), (1, 10, 10.1), (2, 10.1, 20), (3, 20, 30))]
    assert revoice.turns(p, ["a", "b", "a", "b"]) == [(0.0, 20, "a"), (20, 30, "b")]
    assert revoice.turns(p, ["a", "a", "", "b"]) == [(0.0, 10, "a"), (10, 20, ""), (20, 30, "b")]


SR = 22050


@pytest.fixture()
def song(monkeypatch):
    """30 s: a tone as the voice, a deeper one as the music; the voice exchange halves (a) or doubles (b) the pitch"""
    import soundfile as sf
    t = np.arange(30 * SR) / SR
    vocals = np.repeat(0.2 * np.sin(2 * np.pi * 400 * t)[:, None], 2, 1).astype(np.float32)
    music = np.repeat(0.1 * np.sin(2 * np.pi * 60 * t)[:, None], 2, 1).astype(np.float32)
    asked = []

    def change(voice, source, out, steps, report, cancelled, move=None, singing=False):
        x, sr = sf.read(source, dtype="float32", always_2d=True)
        asked.append((voice, len(x) / sr))
        report("Changing the voice: 50 %", 0.5)
        y = np.sin(2 * np.pi * (200 if voice == "a" else 800) * np.arange(len(x)) / sr).astype(np.float32) * 0.2
        sf.write(out, y * (np.abs(x).max(1) > 0), sr)
    monkeypatch.setattr(revoice, "change", change)
    monkeypatch.setattr(revoice, "rap_shift", lambda *a, **k: None)
    monkeypatch.setattr(revoice, "voice_name", lambda v: {"a": "Anna", "b": "Ben"}.get(v, v))
    return vocals, music, asked


def pitch(x: np.ndarray, a: float, b: float) -> float:
    """the strongest tone above 100 Hz between two times"""
    y = x[int(a * SR):int(b * SR)].mean(1)
    f = np.abs(np.fft.rfft(y * np.hanning(len(y))))
    hz = np.fft.rfftfreq(len(y), 1 / SR)
    return float(hz[np.argmax(f * (hz > 100))])


def test_every_part_in_its_voice(song):
    vocals, music, asked = song
    said = []
    out = revoice.sing_parts(vocals, music, SR, [(0, 8, "a"), (8, 15, "b"), (15, 22, ""), (22, 30, "a")], 10, lambda p, t: said.append((p, t)))
    assert len(out) == len(vocals) and np.abs(out).max() <= 1
    assert [round(pitch(out, a, b)) for a, b in ((1, 7), (9, 14), (16, 21), (23, 29))] == [200, 800, 400, 200]
    assert [v for v, _ in asked] == ["a", "b"]                                # each voice once, and only with its own parts
    assert asked[0][1] == pytest.approx(16 + 2 * revoice.PAUSE + 2 * revoice.EDGE, abs=0.3) and asked[1][1] < 8.5
    assert said[0][1] == "Anna sings: Changing the voice: 50 %" and [p for p, _ in said] == sorted(p for p, _ in said)
    level_ = np.sqrt((out[: len(out) // SR * SR].mean(1).reshape(-1, SR) ** 2).mean(1))
    assert level_.min() > 0.6 * level_.max()                                  # no hole where the voices change


def test_voices_stay_when_the_parts_are_not_heard(song, monkeypatch, tmp_path):
    import soundfile as sf
    vocals, music, asked = song
    path = str(tmp_path / "song.wav")
    sf.write(path, vocals + music, SR)
    monkeypatch.setattr(revoice, "problem_with", lambda v: None)
    monkeypatch.setattr(revoice, "separate", lambda p: (vocals, music, SR))
    monkeypatch.setattr(revoice, "_has_vocals", lambda v, m: True)
    monkeypatch.setattr(sections, "ensure", lambda stage: "folder")
    monkeypatch.setattr(sections, "listen", lambda *a, **k: [])
    with pytest.raises(RuntimeError, match="could not hear"):
        revoice.revoice_parts(path, ["a", "b", "a", "b"], LYRICS)
    assert not asked
    heard = [(0.5, 4, V1[0][2]), (4, 7.5, V1[1][2]), (8, 11, CH[0]), (11, 15, CH[1]), (15.5, 18, V2[0]), (18, 22, V2[1])]
    monkeypatch.setattr(sections, "listen", lambda *a, **k: heard)
    missing = revoice.revoice_parts(path, ["a", "b", "a", "b"], LYRICS, "English")
    assert isinstance(missing, list) and {v for v, _ in asked} == {"a", "b"}
    x, _ = sf.read(path, always_2d=True)
    assert round(pitch(x, 1, 7)) == 200 and round(pitch(x, 9, 14)) == 800
    monkeypatch.setattr(sections, "ensure", lambda stage: None)
    with pytest.raises(RuntimeError, match="could not be downloaded"):
        revoice.revoice_parts(path, ["a", "b"], LYRICS)


def test_the_request_knows_who_leads():
    from api.routes.music_gen import GenerateMusicRequest, _lead
    assert _lead(GenerateMusicRequest(singer_voice="a", singer_parts=["b", ""])) == "a"
    assert _lead(GenerateMusicRequest(singer_parts=["", "b"])) == "b"
    assert _lead(GenerateMusicRequest()) == ""
