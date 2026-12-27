import numpy as np
import pytest
import soundfile as sf

from services import myvoice, soulx

SR = 44100


def tone(f0: float, seconds: float, lead: float = 0.0, amp: float = 0.4) -> np.ndarray:
    """a voiced sound (a tone with overtones) with `lead` seconds of silence before and after"""
    t = np.arange(int(seconds * SR)) / SR
    x = sum(amp / k * np.sin(2 * np.pi * f0 * k * t) for k in (1, 2, 3))
    pad = np.zeros(int(lead * SR))
    return np.concatenate([pad, x, pad]).astype(np.float32)


@pytest.fixture()
def home(tmp_path, monkeypatch):
    monkeypatch.setattr(myvoice, "OWN", tmp_path / "my-voices")
    return tmp_path


def wav(tmp_path, name, x, sr=SR):
    p = str(tmp_path / name)
    sf.write(p, x, sr)
    return p


def test_trim_cuts_the_silence_at_both_ends():
    x = tone(200, 1.0, lead=1.0)
    y = myvoice.trim(x)
    assert 1.0 <= len(y) / SR < 1.3


def test_gender_from_pitch():
    assert myvoice.estimate_gender(tone(110, 2.0)) == "male"
    assert myvoice.estimate_gender(tone(240, 2.0)) == "female"
    assert myvoice.estimate_gender(np.zeros(SR, np.float32)) == ""


def test_quality_hints():
    assert myvoice.quality(tone(150, 1.0, lead=0.5, amp=0.4))["ok"]
    assert myvoice.quality(np.clip(tone(150, 1.0, amp=3.0), -1, 1))["hint"] == "clipped"
    assert myvoice.quality(tone(150, 1.0, lead=0.5, amp=0.001))["hint"] == "quiet"
    noisy = (np.random.default_rng(1).normal(0, 0.2, SR)).astype(np.float32)
    assert myvoice.quality(noisy)["hint"] == "noisy"


def test_build_makes_a_voice_that_is_listed(home):
    clips = [wav(home, f"s{i}.wav", tone(120, 4.0, lead=0.5)) for i in range(4)]       # 16 s of speech
    v = myvoice.build("My Voice", clips)
    assert v["id"] == "my-my-voice" and v["own"] and v["gender"] == "male"
    ref, sr = sf.read(str(myvoice.OWN / v["id"] / "prompt.wav"))
    assert sr == SR and 14 < len(ref) / sr <= 25.5
    assert abs(np.max(np.abs(ref)) - 0.9) < 0.01
    assert [x["id"] for x in myvoice.own_voices()] == [v["id"]]
    assert myvoice.voice_dir(v["id"]) == myvoice.OWN / v["id"]
    assert soulx.voice_dir(v["id"]) == myvoice.OWN / v["id"]
    assert soulx.voice_dir("f1-clear") == soulx.VOICES / "f1-clear"                      # a built-in voice is left alone


def test_build_keeps_at_most_25_seconds_of_speech_and_adds_sung_notes(home):
    clips = [wav(home, f"s{i}.wav", tone(220, 10.0)) for i in range(6)]                 # 60 s
    sung = [wav(home, "n.wav", tone(330, 6.0))]
    v = myvoice.build("Lead", clips, sung, gender="female")
    ref, sr = sf.read(str(myvoice.OWN / v["id"] / "prompt.wav"))
    assert len(ref) / sr <= 25 + 10 + 1 and v["sung"] and v["gender"] == "female"


def test_build_refuses_too_little_and_no_name(home):
    short = [wav(home, "a.wav", tone(120, 2.0))]
    with pytest.raises(ValueError, match="too short"):
        myvoice.build("X", short)
    with pytest.raises(ValueError, match="name"):
        myvoice.build("  ", short)


def test_same_name_twice_gets_a_new_folder_and_delete_works(home):
    clips = [wav(home, f"s{i}.wav", tone(120, 4.0)) for i in range(4)]
    a = myvoice.build("Me", clips)
    b = myvoice.build("Me", clips)
    assert a["id"] != b["id"]
    assert myvoice.delete(a["id"]) and not myvoice.delete(a["id"])
    assert not myvoice.delete("../etc") and not myvoice.delete("f1-clear")
    assert [x["id"] for x in myvoice.own_voices()] == [b["id"]]


def test_export_and_import_move_a_voice_to_another_pc(home, tmp_path, monkeypatch):
    clips = [wav(home, f"s{i}.wav", tone(120, 4.0)) for i in range(4)]
    v = myvoice.build("Me", clips, gender="male")
    f = str(tmp_path / "me.amsvoice")
    myvoice.export_voice(v["id"], f)
    monkeypatch.setattr(myvoice, "OWN", tmp_path / "other-pc")          # the other computer
    w = myvoice.import_voice(f)
    assert w["id"] == "my-me" and w["gender"] == "male" and w["own"]
    assert (myvoice.OWN / w["id"] / "prompt.wav").read_bytes() == (tmp_path / "my-voices" / v["id"] / "prompt.wav").read_bytes()
    assert myvoice.import_voice(f)["id"] == "my-me-2"                    # a taken name gets a number
    bad = tmp_path / "x.amsvoice"
    bad.write_bytes(b"nope")
    with pytest.raises(ValueError, match="not a voice file"):
        myvoice.import_voice(str(bad))
    with pytest.raises(ValueError):
        myvoice.export_voice("nope", f)


def test_rename_changes_the_name_everywhere(home):
    clips = [wav(home, f"s{i}.wav", tone(120, 4.0)) for i in range(4)]
    v = myvoice.build("Me", clips)
    r = myvoice.rename(v["id"], "  Lead   singer ")
    assert r["name"] == "Lead singer" and r["singer"] == "Lead singer" and r["id"] == v["id"]
    assert myvoice.own_voices()[0]["name"] == "Lead singer"
    with pytest.raises(ValueError):
        myvoice.rename(v["id"], "  ")
    with pytest.raises(ValueError):
        myvoice.rename("nope", "x")


def test_gender_can_be_changed_and_drops_the_stored_sample(home):
    clips = [wav(home, f"s{i}.wav", tone(120, 4.0)) for i in range(4)]
    v = myvoice.build("Me", clips, gender="female")
    d = myvoice.OWN / v["id"]
    (d / "test.wav").write_bytes(b"x")
    assert myvoice.own_voices()[0]["sample"] == str(d / "test.wav")
    assert myvoice.set_gender(v["id"], "male")["gender"] == "male"
    assert not (d / "test.wav").exists() and myvoice.own_voices()[0]["sample"] is None
    with pytest.raises(ValueError):
        myvoice.set_gender(v["id"], "other")


def test_pitch_shift_is_stored_clamped_and_drops_the_sample(home, monkeypatch):
    from services import revoice
    clips = [wav(home, f"s{i}.wav", tone(120, 4.0)) for i in range(4)]
    v = myvoice.build("Me", clips)
    d = myvoice.OWN / v["id"]
    (d / "test.wav").write_bytes(b"x")
    assert myvoice.set_pitch(v["id"], -12)["shift"] == -12 and not (d / "test.wav").exists()
    assert revoice.voice_shift(v["id"]) == -12
    assert myvoice.set_pitch(v["id"], -4)["shift"] == 0                              # never out of key with the music
    assert myvoice.set_pitch(v["id"], -40)["shift"] == -12 and myvoice.set_pitch(v["id"], 99)["shift"] == 12
    assert revoice.voice_shift("f1-clear") == 0                                      # a built-in voice has none
    with pytest.raises(ValueError):
        myvoice.set_pitch("nope", 1)


def test_own_voices_are_in_the_voice_list(home):
    clips = [wav(home, f"s{i}.wav", tone(120, 4.0)) for i in range(4)]
    v = myvoice.build("Me", clips)
    ids = [x["id"] for x in soulx.voices()]
    assert v["id"] in ids and "f1-clear" in ids


def test_singing_is_added_to_a_voice_that_exists(home):
    v = myvoice.build("Me", [wav(home, f"s{i}.wav", tone(120, 4.0)) for i in range(4)], [wav(home, "la.wav", tone(200, 2.0))])
    d = myvoice.OWN / v["id"]
    before, _ = sf.read(str(d / "train.wav"))
    prompt = (d / "prompt.wav").read_bytes()
    w = myvoice.add_singing(v["id"], [wav(home, f"n{i}.wav", tone(300, 2.0)) for i in range(3)])
    after, _ = sf.read(str(d / "train.wav"))
    speech = len(before) - int(v["train_sung"] * SR)
    assert np.allclose(after[-speech:], before[-speech:], atol=1e-3)                  # the sentences are untouched
    assert w["train_sung"] > v["train_sung"] + 6 and abs(len(after) / SR - w["recorded"]) < 0.1
    assert abs(len(after) / SR - w["train_sung"] - speech / SR) < 0.1
    assert len(w["sung_notes"]) == 4 and (d / "prompt.wav").read_bytes() == prompt
    with pytest.raises(ValueError):
        myvoice.add_singing(v["id"], [wav(home, "x.wav", np.zeros(SR, np.float32))])


def test_singing_for_a_voice_that_has_only_its_reference(home):
    v = myvoice.build("Old", [wav(home, f"s{i}.wav", tone(120, 4.0)) for i in range(4)])
    d = myvoice.OWN / v["id"]
    (d / "train.wav").unlink()
    w = myvoice.add_singing(v["id"], [wav(home, "n.wav", tone(300, 2.0))])
    assert (d / "train.wav").exists() and 1.9 < w["train_sung"] < 2.8 and w["recorded"] > 17


def test_voice_remembers_its_speaking_pitch_and_the_song_is_brought_to_it(home, monkeypatch):
    import soundfile as sf
    from services import revoice
    clips = [wav(home, f"s{i}.wav", tone(110, 4.0)) for i in range(4)]
    v = myvoice.build("Me", clips)
    assert 100 < v["f0"] < 120 and v["sung_seconds"] == 0.0
    t = np.arange(int(44100 * 4)) / 44100
    song = home / "song.wav"
    for hz, want in ((147, 0), (185, 0), (220, 0), (260, 0), (350, -12), (60 * 1.25, 12)):       # only whole octaves: the music is not moved
        sf.write(str(song), (0.4 * np.sin(2 * np.pi * hz * t)).astype("float32"), 44100)
        assert revoice.auto_shift(str(song), v["id"]) == want, hz
        assert revoice.auto_shift(str(song), "f1-clear") == 0                          # a built-in voice: nothing


def test_the_reference_has_some_sung_notes_and_then_speech(home):
    from services import revoice
    speech = [wav(home, f"s{i}.wav", tone(120, 5.0)) for i in range(5)]
    sung = [wav(home, f"n{i}.wav", tone(hz, 3.5)) for i, hz in enumerate((300, 330, 390, 600))]
    v = myvoice.build("Me", speech, sung)
    assert v["sung_seconds"] == pytest.approx(6.0, abs=0.5)
    ref = revoice.reference_clip(str(myvoice.OWN / v["id"] / "prompt.wav"), 20.0)
    import soundfile as sf
    x, sr = sf.read(ref)
    assert len(x) / sr == pytest.approx(20.0, abs=0.2)
    assert myvoice.median_f0(x[: 5 * sr], sr) > 250 and myvoice.median_f0(x[7 * sr:], sr) < 150        # singing, then speech
    # everything is kept for the training, and the sung notes are known
    assert sf.info(str(myvoice.OWN / v["id"] / "train.wav")).duration == pytest.approx(v["recorded"], abs=0.1) and v["recorded"] > 38
    assert v["train_sung"] == pytest.approx(4 * 3.7, abs=0.5) and v["sung_notes"][0] == pytest.approx(62.4, abs=0.3) and len(v["sung_notes"]) == 4
    assert v["sung_notes"][3] == pytest.approx(74.4, abs=0.3)


def test_a_held_note_is_not_a_loud_room(home):
    assert myvoice.quality(tone(220, 3.0))["hint"] == "noisy"
    q = myvoice.quality(tone(220, 3.0), sung=True)
    assert q["hint"] == "" and q["f0"] == pytest.approx(220, abs=3)
    rng = np.random.default_rng(1)
    assert myvoice.quality((rng.normal(size=SR * 2) * 0.05).astype(np.float32), sung=True)["hint"] == "empty"


def sung(f0, harmonics, seconds=2.0):
    t = np.arange(int(seconds * SR)) / SR
    x = sum(a * np.sin(2 * np.pi * f0 * (k + 1) * t) for k, a in enumerate(harmonics))
    return (0.3 * x / np.abs(x).max()).astype(np.float32)


def test_a_thin_high_note_is_named(home):
    thin, strong = [1, 0.3, 0.1, 0.05], [0.5, 1, 0.8, 0.5]          # +10 dB and -6 dB
    assert myvoice.softness(sung(300, thin), 300) == pytest.approx(10.5, abs=1)
    assert myvoice.softness(sung(300, strong), 300) == pytest.approx(-6, abs=1)
    q = lambda f0, h, a=True: myvoice.quality(sung(f0, h), sung=True, open_a=a)["hint"]
    assert q(300, thin) == "soft" and q(180, thin) == "soft" and q(300, strong) == "" and q(110, strong) == ""
    assert q(300, thin, False) == ""            # "oooh" and "uuuh" always have a loud first harmonic
    assert q(600, thin) == ""                   # so high it is so in a strong voice too
    x = np.concatenate([np.zeros(SR, np.float32), sung(300, strong), np.zeros(SR // 2, np.float32)])
    assert myvoice.quality(x, sung=True, open_a=True)["hint"] == ""


@pytest.mark.parametrize("f0", [100, 155, 196, 330, 700, 1000])
def test_the_height_of_a_soft_low_note(home, f0):
    """a tone with almost no overtones was taken for the highest note that is looked for (1102 Hz)"""
    assert myvoice.median_f0(sung(f0, [1, 0.05]), SR, 2, myvoice.SUNG_TOP) == pytest.approx(f0, rel=0.03)


def test_a_very_thin_low_note_is_named_too(home):
    assert myvoice.quality(sung(155, [1, 0.05, 0.02, 0.01]), sung=True, open_a=True)["hint"] == "soft"


# ---- a voice from an audio file ----
def test_upload_needs_the_permission(home):
    f = wav(home, "a.wav", tone(120, 12.0))
    with pytest.raises(ValueError, match="permission"):
        myvoice.upload("A", [f])
    assert not myvoice.own_voices()


def test_upload_makes_a_voice_without_the_long_pauses(home):
    x = np.concatenate([tone(120, 5.0, lead=2.0), tone(130, 5.0, lead=2.0)])
    made = myvoice.upload("From a file", [wav(home, "a.wav", x, 44100)], permission=True)
    v = myvoice.own_voices()[0]
    assert v["name"] == "From a file" and v["uploaded"] and not v["trained"] and v["gender"] == "male" and "permission" in v["credit"]
    assert 9.5 < made["seconds"] < 11.5 and made["train_sung"] == 0 and not made["noisy"]


def test_upload_reads_flac_and_only_the_start_of_a_long_file(home, monkeypatch):
    monkeypatch.setattr(myvoice, "MAX_FILE", 12.0)
    f = str(home / "a.flac")
    sf.write(f, tone(220, 40.0), SR)
    assert myvoice.upload("B", [f], permission=True)["recorded"] < 13


def test_upload_says_when_there_is_too_little_or_nothing(home):
    for x in (tone(120, 3.0), np.zeros(SR * 20, np.float32)):
        with pytest.raises(ValueError, match="too little voice"):
            myvoice.upload("C", [wav(home, "c.wav", x)], permission=True)
    bad = home / "d.mp3"
    bad.write_bytes(b"this is no sound")
    with pytest.raises(ValueError, match="could not be read"):
        myvoice.upload("D", [str(bad)], permission=True)


def test_upload_warns_when_there_are_no_quiet_pauses(home):
    x = tone(150, 12.0) + np.random.default_rng(1).normal(0, 0.05, SR * 12).astype(np.float32)
    assert myvoice.upload("E", [wav(home, "e.wav", x)], permission=True)["noisy"]
