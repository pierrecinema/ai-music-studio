"""A remix as a club version: tempo, layout of the vocals and the beat of the new music (services/club_remix.py)."""
import numpy as np
import pytest

from services import club_remix as cr


def test_the_vocals_are_stretched_as_little_as_possible():
    assert cr.matching_tempo(130, 124) == 130
    assert cr.matching_tempo(174, 90) == 87             # drum and bass to hip hop: half time
    assert cr.matching_tempo(70, 140) == 140
    assert cr.bars_for(31, 124) == 16 and cr.bars_for(1, 124) == 8


def test_the_same_length_keeps_the_song_as_it_is():
    assert cr.layout([0, 1, 1, 0, 1, 1, 1, 1], 8) == list(range(8))
    assert cr.layout([1, 1, 1, 1, 1], 8) == [0, 1, 2, 3, 4, None, None, None]


def test_a_shorter_remix_takes_the_part_with_the_most_singing():
    sung = [0.0] * 8 + [1.0] * 12 + [0.2] * 20
    plan = cr.layout(sung, 16)
    assert len(plan) == 16 and plan[:4] == [None] * 4 and plan[4:] == list(range(8, 20))


def test_a_longer_remix_gets_room_and_keeps_every_bar():
    sung = [1.0] * 40
    sung[24:28] = [0.0] * 4
    plan = cr.layout(sung, 72)
    assert len(plan) == 72 and [b for b in plan if b is not None] == list(range(40))
    assert plan[:8] == [None] * 8 and plan[-8:] == [None] * 8
    assert cr.layout([1.0] * 16, 160).count(None) < 100                 # much longer: the singing comes again
    for want in range(8, 260, 4):
        for bars in (1, 3, 4, 9, 40, 97):
            assert len(cr.layout([1.0] * bars, want)) == want


def test_the_vocals_land_on_their_bars():
    sr, bar = 8000, 2.0
    x = np.zeros((sr * 20, 2), np.float32)
    for k in range(9):                                                   # a click at the start of every bar of the song
        x[int((0.5 + k * bar + 0.1) * sr)] = 1.0
    y = cr.lay_out(x, sr, 0.5, bar, [None] * 4 + [2, 3, 4, 5] + [None] * 4)
    assert len(y) == 12 * bar * sr
    hits = np.flatnonzero(y[:, 0] > 0.5) / sr
    assert np.allclose(hits[:4], [8.1, 10.1, 12.1, 14.1], atol=0.001)
    assert not y[: int(7.4 * sr)].any() and not y[int(16.5 * sr):].any()       # nothing outside the part but a beat before and after


def test_a_style_is_written_out_for_the_model():
    t = cr.style_text("dark Tech House, my own words")
    assert t.startswith("dark tech house, hard punchy") and "my own words" in t
    assert "dusty" in cr.style_text("lofi hip hop")
    assert cr.style_text("smooth jazz") == "smooth jazz"


def test_the_phrases_of_the_song_are_found():
    levels = np.full((64, 2), -20.0)
    for k in range(7, 64, 16):                                            # the song changes at bars 7, 15, 23 ...
        levels[k:k + 8] = -8
    assert cr.phrase_start(levels) == 1
    assert cr.phrase_start(np.full((64, 2), -20.0)) == 0 and cr.phrase_start(levels[:10]) == 0


def test_the_words_for_the_model_say_style_and_production():
    t = cr.club_caption(cr.style_text("drum and bass, dark") + ", instrumental")
    assert "breakbeat" in t and ", dark, peak time" in t and "heavy drop" in t and t.lower().count("instrumental") == 1
    assert "instrumental" not in cr.club_caption(cr.style_text("trance"), sung=True) and "drop" not in cr.club_caption(cr.style_text("lofi hip hop"))
    soft, hard = (cr.club_caption(cr.style_text("house"), p) for p in (30, 90))
    assert "laid-back" in soft and "high energy" in hard and "energy" not in cr.club_caption(cr.style_text("house"))
    # what a style sounds like stands first and is its own: the same long list behind every style made the model play deep house every time
    words = [set(x.strip() for x in cr.STYLES[n].split(",")) for n in cr.STYLES]
    assert max(sum(w in x for x in words) for w in set.union(*words)) <= 4 and all(any(k in cr.STYLES[n] for k in ("kick", "drum", "beat", "dembow")) for n in cr.STYLES)


def test_a_style_is_described_once():
    pytest.importorskip("fastapi")
    from api.routes.music_gen import GenerateMusicRequest, _compose_prompt
    ask = lambda text, **k: _compose_prompt(GenerateMusicRequest(engine="ace-step-cpp", prompt=text, **k))  # noqa: E731
    assert ask("techno", remix_vocals="keep").lower().count("warehouse") == 1
    assert "dance floor" not in ask("techno") and "warehouse" in ask("techno")          # outside the Remix page as before
    assert "warehouse" in ask("industrial techno, rave", remix_vocals="keep")


def test_the_vocals_can_sing_in_another_key():
    pytest.importorskip("scipy")
    from services.master_export import ffmpeg_exe
    if not ffmpeg_exe():
        pytest.skip("no ffmpeg")
    t = np.arange(44100 * 3) / 44100
    x = (0.3 * np.sin(2 * np.pi * 220 * t + 1.5 * np.sin(2 * np.pi * 5.5 * t)))[:, None]      # a sung tone moves a little.repeat(2, 1).astype(np.float32)
    try:
        y = cr.stretch(x, 44100, 1.2, 3)
    except RuntimeError:
        pytest.skip("this ffmpeg has no rubberband")
    turns = np.diff(np.signbit(y[22050:-22050, 0])).sum() / 2 / ((len(y) - 44100) / 44100)
    assert len(y) == round(len(x) * 1.2) and turns == pytest.approx(220 * 2 ** (3 / 12), rel=0.01)


def _song(tmp_path, bpm=120, seconds=40):
    pytest.importorskip("scipy")
    sf = pytest.importorskip("soundfile")
    sr = 44100
    t = np.arange(sr * seconds) / sr
    voice = (0.3 * np.sin(2 * np.pi * 220 * t) * (np.sin(2 * np.pi * 2 * t) > 0))[:, None].repeat(2, 1).astype(np.float32)
    music = np.zeros_like(voice)
    for k in range(int(seconds * bpm / 60)):
        a = int(k * 60 / bpm * sr)
        music[a:a + 2000] += (0.6 * np.sin(2 * np.pi * 60 * np.arange(2000) / sr) * np.linspace(1, 0, 2000))[:, None].astype(np.float32)[: len(music) - a]
    p = tmp_path / "song.wav"
    sf.write(p, voice + music, sr)
    return str(p), (lambda path, report: (voice, music, sr))


@pytest.mark.parametrize("mode", ["keep", "none", "sing"])
def test_prepare_plans_the_remix_at_the_new_tempo_and_length(tmp_path, monkeypatch, mode):
    sf = pytest.importorskip("soundfile")
    pytest.importorskip("librosa")
    monkeypatch.setattr(cr, "key_name", lambda m, sr, v=None: "A minor")
    path, stems = _song(tmp_path)
    out = str(tmp_path / "out.wav")
    plan = cr.prepare(path, mode, 126, 60, out, stems=stems, grid={"bpm": 120.0, "downbeat": 0.0, "steady": True}, style="techno")
    assert plan["bpm"] == 126 and plan["bars"] == 32 and plan["seconds"] == pytest.approx(32 * 240 / 126, abs=0.01)
    # the model plays from the song itself, laid out like the remix; two bars more, because it may begin a little late
    assert sf.info(plan["heard"]).duration == pytest.approx(plan["seconds"] + (0 if mode == "sing" else cr.EXTRA_BARS * 240 / 126), abs=0.01)
    if mode != "sing":
        assert plan["kit"] == "techno" and plan["heard"] in plan["files"]
    assert plan["key"] == (None if mode == "sing" else "A minor")
    n = int(plan["seconds"] * 44100)
    sf.write(tmp_path / "m.wav", np.random.default_rng(1).normal(0, 0.1, (n - 3000, 2)).astype(np.float32), 44100)
    sung = []                                                              # the model's own singing is taken out only under the original vocals
    without = lambda p: sung.append(p) or sf.read(p, dtype="float32", always_2d=True)  # noqa: E731
    made = cr.finish(str(tmp_path / "m.wav"), plan, tracker=lambda x, sr: None, without=without)
    assert len(sung) == (mode == "keep")
    assert set(made) == ({"Vocals", "Vocal effects", "Drums", "Music"} if mode == "keep" else set())
    if mode == "sing":
        return
    if mode == "keep":                                                    # the volume dial: 6 dB down is half as loud against the music
        share = lambda m: sf.read(m["Vocals"])[0].std() / sf.read(m["Music"])[0].std()  # noqa: E731
        sf.write(tmp_path / "m2.wav", np.random.default_rng(1).normal(0, 0.1, (n - 3000, 2)).astype(np.float32), 44100)
        assert share(cr.finish(str(tmp_path / "m2.wav"), {**plan, "voice_db": -6}, tracker=lambda x, sr: None, without=lambda p: None)) == pytest.approx(share(made) / 2, rel=0.08)
    assert plan["lyrics"].startswith("[Intro]") and "[Drop]" in plan["lyrics"] and len(plan["files"]) == (3 if mode == "keep" else 2)
    whole = sf.info(tmp_path / "m.wav").frames
    assert whole == int(round(32 * 240 / 126 * 44100)) and all(sf.info(f).frames == whole for f in made.values())
    y, _ = sf.read(tmp_path / "m.wav")
    assert y.std() > 0.02 and np.abs(y).max() <= 0.9


def test_a_remix_of_drums_only_gets_the_chords_of_the_song(tmp_path):
    sf = pytest.importorskip("soundfile")
    pytest.importorskip("librosa")
    from services import club_arrange as ca
    sr, bar = 44100, 240 / 120
    t = np.arange(int(16 * bar * sr)) / sr
    noise = np.random.default_rng(2).normal(0, 0.1, (len(t), 2)).astype(np.float32)
    chord = sum(0.1 * np.sin(2 * np.pi * f * t) for f in (293.66, 349.23, 440.0, 587.33)).astype(np.float32)[:, None].repeat(2, 1)
    plan = {"tempo": 120, "pump": True, "song": str(tmp_path / "song.flac"),
            "plan": [{"part": "build", "at": 0, "bars": 4, "song": [0]}, {"part": "drop", "at": 4, "bars": 12, "song": [4, 8, 12]}]}
    sf.write(plan["song"], chord, sr)
    assert ca.notes(noise, sr)[0] < cr.NO_CHORDS < 0.2 < ca.notes(chord, sr)[0]
    made = cr.with_chords(noise, sr, plan)
    clear, share = ca.notes(made, sr)
    assert len(made) == len(noise) and clear > 0.2 and set(np.argsort(-share)[:3]) == {2, 5, 9}         # D minor
    sf.write(plan["song"], noise, sr)
    assert np.array_equal(cr.with_chords(noise, sr, plan), noise)


def test_a_key_is_named_when_no_other_comes_close(monkeypatch):
    pytest.importorskip("librosa")
    x = np.random.default_rng(3).normal(0, 0.1, (22050 * 3, 2)).astype(np.float32)
    for notes, key in (([.32, .3, 1, .53, .22, .19, .07, .09, .01, .09, .03, 0], "D minor"), ([1.0, 0.0] * 6, None)):
        monkeypatch.setattr(cr, "without_overtones", lambda c, n=np.array(notes): n)
        assert cr.key_name(x, 22050) == key


def test_one_low_note_does_not_make_a_major_key():
    c = np.array([.2, .3, 1, .2, .1, .3, .41, .16, .1, .25, .1, .1])            # a D and its overtones
    assert cr.without_overtones(c)[6] < 0.1 < cr.without_overtones(c)[5]


def test_a_song_without_singing_cannot_keep_its_vocals(tmp_path):
    path, stems = _song(tmp_path)
    silent = lambda p, r: (np.zeros((44100 * 40, 2), np.float32), stems(p, r)[1], 44100)  # noqa: E731
    with pytest.raises(RuntimeError, match="no vocals to keep"):
        cr.prepare(path, "keep", 124, None, str(tmp_path / "o.wav"), stems=silent, grid={"bpm": 120.0, "downbeat": 0.0})


def test_music_that_begins_late_starts_on_the_one_that_is_heard(tmp_path):
    import soundfile as sf
    sr, beat = 22050, 0.5
    x = np.zeros((sr * 40, 2), np.float32)
    for i in range(80):                                                      # a kick on every beat, the loud "one" is the third beat of the file
        a = int(i * beat * sr)
        x[a:a + 2000] += ((0.8 if i % 4 == 2 else 0.2) * np.sin(2 * np.pi * 60 * np.arange(2000) / sr) * np.exp(-np.arange(2000) / 500))[:, None]
    heard = {"beats": np.arange(80) * beat, "one": 2, "sure": 11.0, "bpm": 120.0, "steady": True}

    def loud(beats):
        sf.write(tmp_path / "m.wav", x, sr)
        cr.finish(str(tmp_path / "m.wav"), {"mode": "none", "tempo": 120.0, "bars": 16, "seconds": 32.0}, tracker=lambda m, r: {**heard, "beats": beats})
        y, _ = sf.read(tmp_path / "m.wav", dtype="float32", always_2d=True)
        return int(np.argmax([np.abs(y[int(i * beat * sr):][:2000]).max() for i in range(4)]))
    assert loud(np.arange(80) * beat) == 2                                   # it follows the song it was played from: the start of the file is the start of the bar
    assert loud(np.arange(80) * beat * 1.01) == 0                            # it has a tempo of its own: bar 1 begins at the "one" that is heard


def test_the_drums_of_the_style_join_in_only_where_the_beat_is_missing():
    from services import club_arrange as ca, club_drums
    sr, tempo = 22050, 126.0
    bar = 240 / tempo
    parts, at = [], 0
    for part, bars in (("intro", 4), ("build", 4), ("drop", 8), ("break", 4), ("drop", 4)):
        parts.append({"part": part, "at": at, "bars": bars, "song": [0]})
        at += bars
    plan = {"tempo": tempo, "bars": at, "plan": parts, "kit": "progressive house"}
    t = np.arange(int(round(at * bar * sr))) / sr
    pads = (0.1 * sum(np.sin(2 * np.pi * f * t) for f in (147, 220, 277, 330)))[:, None].repeat(2, 1).astype(np.float32)
    made = cr.drums_for(pads, sr, plan)
    level = lambda b: float(np.abs(made[int(b * bar * sr):int((b + 1) * bar * sr)]).max())  # noqa: E731
    assert ca.groove(pads, sr, bar, 8, 8) == (False, False) and ca.groove(pads + made, sr, bar, 8, 8) == (True, True)
    late = 0.5 * np.sin(2 * np.pi * 55 * t) * np.clip(np.sin(np.pi * ((t / (bar / 4)) % 1)), 0, 1) ** 2      # a bass that pumps is not a kick
    bass = pads + late[:, None].astype(np.float32)
    assert not ca.groove(bass, sr, bar, 8, 8)[0]
    with_kick = bass + cr.drums_for(bass, sr, plan)
    assert np.abs(with_kick[int(0.1 * sr) - 2000:int(0.1 * sr)]).max() > np.abs(bass[int(0.1 * sr) - 2000:int(0.1 * sr)]).max()      # from the first beat on
    assert level(10) > 0.2 and level(17) == 0 and np.abs(made[int(7.76 * bar * sr):int(7.99 * bar * sr)]).max() == 0      # drop, break, silence before the drop
    own = club_drums.render("house", tempo, [True] * at, sr)[0][: len(pads)]
    assert cr.drums_for(pads + own, sr, plan) is None                        # music with a groove stays as it is
    soft = pads + np.where((t < 4 * bar)[:, None], club_drums._band(own[:, 0], sr, 30, 90)[:, None], own).astype(np.float32)      # a dull kick in the intro is not recognized
    assert not ca.groove(soft, sr, bar, 0, 4)[0] and ca.groove(soft, sr, bar, 8, 8)[0]
    assert cr.drums_for(soft, sr, plan) is None                              # no second kick


def test_the_kick_of_the_app_does_not_rest_in_the_middle_of_a_drop():
    """28.12.2026: the drums of the app took a break of their own after 24 bars, in a trance remix right in the drop."""
    sr, bar = 22050, 240 / 138
    plan = {"tempo": 138.0, "bars": 60, "kit": "trance", "plan": [{"part": "intro", "at": 0, "bars": 8}, {"part": "drop", "at": 8, "bars": 52}]}
    t = np.arange(int(round(60 * bar * sr))) / sr
    pads = (0.1 * sum(np.sin(2 * np.pi * f * t) for f in (147, 220, 277, 330)))[:, None].repeat(2, 1).astype(np.float32)
    from services import club_drums
    made = club_drums._band(cr.drums_for(pads, sr, plan).mean(1), sr, 35, 110)
    loud = [float(np.abs(made[int(b * bar * sr):int((b + 1) * bar * sr)]).max()) for b in range(60)]
    assert min(loud) > 0.5 * max(loud), [round(x, 2) for x in loud]


def test_a_kick_that_is_hardly_heard_does_not_count():
    from services import club_arrange as ca, club_drums
    sr, bar = 22050, 240 / 124
    own = club_drums.render("house", 124.0, [True] * 8, sr, "Kick")[0]
    t = np.arange(len(own)) / sr
    bass = (0.3 * np.sin(2 * np.pi * 55 * t))[:, None].repeat(2, 1).astype(np.float32)
    assert ca.groove(bass + own, sr, bar, 0, 8)[0] and not ca.groove(bass + 0.15 * own, sr, bar, 0, 8)[0]


def test_a_faint_kick_is_taken_out_before_the_kick_of_the_app_joins():
    pytest.importorskip("librosa")
    from services import club_drums
    sr, beat = 22050, 60 / 126
    own = club_drums.render("house", 126.0, [True] * 8, sr, "Kick")[0]
    strike = lambda x: np.sqrt(np.mean([np.mean(club_drums._band(x.mean(1), sr, 35, 400)[int(k * beat * sr):int((k * beat + 0.05) * sr)] ** 2) for k in range(1, 30)]))  # noqa: E731
    assert strike(cr.without_kick(own, sr)) < 0.3 * strike(own)


def test_the_bass_goes_out_before_the_drop_and_comes_back_with_it():
    from services import club_arrange as ca
    sr, tempo = 22050, 120.0
    bar, parts, at = 240 / tempo, [], 0
    for part, bars in (("intro", 4), ("verse", 4), ("build", 4), ("drop", 4), ("break", 4), ("build", 4), ("drop", 4)):
        parts.append({"part": part, "at": at, "bars": bars, "song": [0]})
        at += bars
    t = np.arange(int(at * bar * sr)) / sr
    bass, high = (np.repeat((0.3 * np.sin(2 * np.pi * f * t))[:, None], 2, 1).astype(np.float32) for f in (55, 2000))
    low, top = ca.contrast([bass, high], sr, bar, parts)
    level = lambda x, b: float(np.sqrt(np.mean(x[int((b + 0.1) * bar * sr):int((b + 0.6) * bar * sr)] ** 2)) / (0.3 / np.sqrt(2)))  # noqa: E731
    assert level(low, 1) < 0.15 and level(low, 3) == pytest.approx(1, abs=0.02)            # the second half of the intro has its bass
    assert max(level(low, b) for b in (8, 11, 16, 19, 20, 23)) < 0.15                     # build-ups and the break
    assert all(level(x, b) == pytest.approx(1, abs=0.02) for x in (low, top) for b in (12, 15, 24, 27))      # the drops stay as they are
    assert level(top, 17) == pytest.approx(0.79, abs=0.03)                                # what is above the bass plays on in the break
    assert np.abs(top[int(11.8 * bar * sr):int(11.98 * bar * sr)]).max() < 0.09            # nearly silent just before the drop
    both = ca.contrast([bass + high], sr, bar, parts)[0]
    assert np.allclose(both, low + top, atol=1e-4)                                         # the tracks for the Studio still add up


def test_only_styles_with_a_drop_get_the_contrast():
    assert [cr.is_calm(s) for s in ("tech house, dark", "lofi hip hop", "disco", "hard techno")] == [False, True, True, False]


def test_new_chords_fit_what_is_sung():
    pytest.importorskip("librosa")
    from services import club_arrange as ca
    sr, bar = 22050, 2.0
    t = np.arange(int(8 * bar * sr)) / sr
    tune = [293.66, 392.0, 466.16, 261.63] * 2                               # D, G, A#, C: one held note per bar
    voice = np.concatenate([0.4 * np.sin(2 * np.pi * f * t[: int(bar * sr)]) for f in tune]).astype(np.float32)[:, None].repeat(2, 1)
    sung = ca.sung_notes(voice, sr, bar, 8)
    assert sung.argmax(1).tolist() == [2, 7, 10, 0] * 2
    assert [root for root, _ in ca.new_chords("D minor", sung)] == [2, 7, 10, 0]           # i iv VI VII
    assert ca.new_chords(None, sung) is None and ca.new_chords("C major", sung)[0][1]
    assert not ca.sung_notes(np.zeros((sr, 2), np.float32), sr, bar, 2).any()              # nobody sings
    y = ca.chord_sketch(ca.new_chords("D minor", sung), sr, bar, [{"part": "verse", "at": 0, "bars": 4}, {"part": "drop", "at": 4, "bars": 4}])
    assert len(y) == int(8 * bar * sr) and np.isfinite(y).all() and y[len(y) // 2:].std() > y[: len(y) // 2].std() > 0


@pytest.mark.parametrize("freedom,key,got", [(1, "A minor", None), (2, "A minor", 2), (3, "A minor", 3), (3, None, 2)])
def test_a_free_remix_hears_only_chords(tmp_path, monkeypatch, freedom, key, got):
    sf = pytest.importorskip("soundfile")
    pytest.importorskip("librosa")
    from services import club_arrange as ca
    monkeypatch.setattr(cr, "key_name", lambda m, sr, v=None: key)
    monkeypatch.setattr(ca, "notes", lambda x, sr: (0.3, np.ones(12)))
    path, plain = _song(tmp_path)

    def stems(p, report):                                                  # the song of the other tests has no chords, only a kick
        voice, music, sr = plain(p, report)
        t = np.arange(len(music)) / sr
        return voice, music + 0.05 * sum(np.sin(2 * np.pi * f * t) for f in (440, 523.25, 659.26)).astype(np.float32)[:, None], sr
    plan = lambda f, name: cr.prepare(path, "keep", 126, 60, str(tmp_path / name), stems=stems, grid={"bpm": 120.0, "downbeat": 0.0, "steady": True}, style="techno", freedom=f)  # noqa: E731
    free, close = plan(freedom, "a.wav"), plan(0, "b.wav")
    a, b = sf.read(free["heard"])[0], sf.read(close["heard"])[0]
    assert free.get("freedom") == got and "freedom" not in close and a.shape == b.shape
    assert np.allclose(a, b) == (got is None) and a.std() > 0.01
    assert cr.closeness(freedom, free.get("freedom", 0)) == (cr.FREEST if got == 3 else cr.FREER)


def _six(sr, bar, bars):
    """drums, bass, a guitar and a pad, and as the model often does it: no drums in the intro"""
    t = np.arange(int(bars * bar * sr)) / sr
    two = lambda x: x.astype(np.float32)[:, None].repeat(2, 1)  # noqa: E731
    beat = np.exp(-(t % (bar / 4)) * 30)
    drums = two((0.5 * np.sin(2 * np.pi * 60 * t) + 0.1 * np.sin(2 * np.pi * 2500 * t)) * beat * (t >= 8 * bar))
    tone = lambda f, a: two(a * np.sin(2 * np.pi * f * t))  # noqa: E731
    return {"drums": drums, "bass": tone(90, 0.2), "guitar": tone(700, 0.1), "other": tone(440, 0.2), "piano": tone(900, 0.0001), "vocals": tone(300, 0.0001)}


def test_the_tracks_add_up_to_the_music_again():
    pytest.importorskip("scipy")
    from services import club_arrange as ca
    sr, bar = 8000, 1.0
    six = _six(sr, bar, 12)
    lost = 0.05 * np.random.default_rng(5).normal(0, 1, six["bass"].shape).astype(np.float32)
    music = sum(six.values()) + lost
    done = ca.whole(six, music)
    assert np.abs(sum(done.values()) - music)[100:-100].max() < 1e-3


@pytest.mark.parametrize("mode", ["keep", "none"])
def test_a_remix_comes_in_its_tracks_and_sounds_the_same(tmp_path, mode):
    sf = pytest.importorskip("soundfile")
    pytest.importorskip("librosa")
    sr, bar = 44100, 240 / 126
    six = _six(sr, bar, 16)
    plan = {"mode": mode, "tempo": 126.0, "bars": 16, "seconds": 16 * bar, "kit": "techno", "pump": True, "contrast": True, "voice": str(tmp_path / "v.flac"),
            "plan": [{"part": "verse", "at": 0, "bars": 8, "song": [0, 4]}, {"part": "drop", "at": 8, "bars": 8, "song": [0, 4]}]}
    sf.write(plan["voice"], 0.3 * six["other"], sr)
    made, heard = {}, {}
    for name, split in (("tracks", lambda x, r, near, report: ({k: v * 0.9 for k, v in six.items()}, sr)), ("one", lambda *a: None)):
        out = str(tmp_path / f"{name}.wav")
        sf.write(out, sum(six.values()), sr, subtype="FLOAT")
        made[name] = cr.finish(out, plan, tracker=lambda x, r: None, without=lambda p: None, split=split)
        heard[name] = sf.read(out)[0]
    assert np.array_equal(heard["tracks"], heard["one"])                   # the remix itself is not touched
    vocals = {"Vocals", "Vocal effects"} if mode == "keep" else set()
    assert set(made["tracks"]) == {"Drums", "Bass", "Guitar", "Synths"} | vocals                # the piano is empty
    assert set(made["one"]) >= ({"Music"} | vocals if mode == "keep" else set())
    if mode == "keep":
        add = lambda m: sum(sf.read(f)[0] for f in m.values())  # noqa: E731
        assert np.abs(add(made["tracks"]) - add(made["one"]))[2000:-2000].max() < 0.01           # and its tracks add up to it


def test_without_demucs_the_remix_is_made_as_before(monkeypatch, tmp_path):
    pytest.importorskip("soundfile")
    stems = pytest.importorskip("api.routes.stems")

    def missing(*a, **k):
        raise stems.HTTPException(503, "Demucs is not installed")
    monkeypatch.setattr(stems, "run_split", missing)
    assert cr.six_tracks(np.zeros((1000, 2), np.float32), 8000, str(tmp_path / "x.wav")) is None and not list(tmp_path.iterdir())
    monkeypatch.setattr(stems, "run_split", lambda *a, **k: (_ for _ in ()).throw(stems.Cancelled()))
    with pytest.raises(stems.Cancelled):
        cr.six_tracks(np.zeros((1000, 2), np.float32), 8000, str(tmp_path / "x.wav"))
