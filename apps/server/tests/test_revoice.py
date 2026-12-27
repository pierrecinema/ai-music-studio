import numpy as np

from services.revoice import _has_vocals, mix, voice_gender, voice_name


def test_voices_known():
    assert voice_name("f1-clear") == "Anna"
    assert voice_gender("f1-clear") == "female"
    assert voice_gender("m3-clear") == "male"
    assert voice_gender("nope") == ""


def test_mix_puts_the_new_voice_at_the_old_level():
    sr = 44100
    t = np.arange(sr * 2) / sr
    music = np.stack([0.1 * np.sin(2 * np.pi * 110 * t)] * 2, 1).astype(np.float32)
    old = np.stack([0.3 * np.sin(2 * np.pi * 440 * t)] * 2, 1).astype(np.float32)
    new = (0.05 * np.sin(2 * np.pi * 330 * t)).astype(np.float32)[:, None]
    out = mix(music, sr, new, sr, old)
    v = out - music
    assert out.shape == music.shape
    assert abs(np.sqrt(np.mean(v[:, 0] ** 2)) - np.sqrt(np.mean(old[:, 0] ** 2))) < 0.02
    assert np.allclose(v[:, 0], v[:, 1])                      # in the middle


def test_vocals_detected():
    music = np.full((44100, 2), 0.1, np.float32)
    assert _has_vocals(np.full((44100, 2), 0.1, np.float32), music)
    assert not _has_vocals(np.full((44100, 2), 0.0005, np.float32), music)


def test_chunk_count_a_short_reference_needs_fewer_passes():
    from services.revoice import chunk_count
    assert chunk_count(60, 25) == 12          # 30 s window minus a 25 s reference: 5 s of song per pass
    assert chunk_count(60, 15) == 4           # 15 s per pass
    assert chunk_count(60, 40) == 12          # a longer reference is cut to 25 s by Seed-VC
    assert chunk_count(1, 10) == 1


def test_progress_text_percent_and_time_left():
    from services.revoice import progress_text
    t, f = progress_text(1, 4, 5, 20, 3)
    assert t == "Changing the voice: 6 % · part 1 of 4 · step 5 of 80" and abs(f - 0.0625) < 1e-9            # too early for a time
    t, f = progress_text(2, 4, 10, 20, 120)                                   # 37.5 % after 2 minutes
    assert t.startswith("Changing the voice: 37 % · part 2 of 4 · step 30 of 80") and "about 3 min left" in t
    t, f = progress_text(4, 4, 20, 20, 300)
    assert f == 0.99 and "Changing the voice: 99 %" in t


def test_reference_clip_cuts_a_long_reference(tmp_path, monkeypatch):
    import soundfile as sf
    from services import revoice
    monkeypatch.setattr(revoice, "CACHE", tmp_path / "cache")
    sr = 22050
    t = np.arange(sr * 30) / sr
    long = (0.3 * np.sin(2 * np.pi * 200 * t)).astype(np.float32)
    p = tmp_path / "ref.wav"
    sf.write(str(p), long, sr)
    out = revoice.reference_clip(str(p), 15.0)
    assert out != str(p) and abs(sf.info(out).duration - 15.0) < 0.1
    assert revoice.reference_clip(out, 15.0) == out                           # already short: used as it is
    assert revoice.reference_clip(str(p), 15.0) == out                        # cached


def _sung(sr, f, amp=0.3, seconds=4):
    t = np.arange(sr * seconds) / sr
    return (amp * np.sin(2 * np.pi * f * t) * (0.6 + 0.4 * np.sin(2 * np.pi * 3 * t))).astype(np.float32)


def test_the_new_voice_is_as_wide_as_the_old_one_and_only_where_it_was():
    sr = 44100
    a, b = _sung(sr, 440), _sung(sr, 660, 0.12)
    b[: sr * 2] = 0                                             # narrow first half, wide second half
    old, new = np.stack([a + b, a - b], 1), _sung(sr, 330)
    out = mix(np.zeros_like(old), sr, new, sr, old)
    side, mid = (out[:, 0] - out[:, 1]) / 2, (out[:, 0] + out[:, 1]) / 2
    level = lambda x: float(np.sqrt(np.mean(x ** 2)))           # noqa: E731
    late, early = slice(int(sr * 2.7), int(sr * 3.6)), slice(int(sr * 0.3), int(sr * 1.3))
    assert abs(level(side[late]) / level(b[late]) - 1) < 0.35
    assert level(side[early]) < 0.1 * level(side[late])
    assert np.allclose(mid, new * (level(mid) / level(new)), atol=2e-3)      # in mono nothing is added


def test_a_loud_note_does_not_make_the_whole_song_quieter():
    sr = 44100
    music = np.stack([_sung(sr, 110, 0.5)] * 2, 1)
    voice = _sung(sr, 440, 0.3)
    voice[sr * 2: sr * 2 + 2000] *= 4
    out = mix(music, sr, voice, sr, np.stack([_sung(sr, 440, 0.3)] * 2, 1))
    assert np.abs(out).max() <= 0.981
    plain = music[:sr, 0] + voice[:sr] * (np.dot(out[:sr, 0] - music[:sr, 0], voice[:sr]) / np.dot(voice[:sr], voice[:sr]))
    assert np.allclose(out[:sr, 0], plain, atol=2e-3)           # a second away from the peak nothing changed


def test_every_line_gets_the_level_of_the_old_one():
    from services.revoice import follow
    sr = 22050
    level = np.repeat([0.3, 0.3, 0.0, 0.2, 0.2, 0.3, 0.3], sr * 2)              # lines with a pause in between
    off = np.repeat([0.5, 0.5, 1.0, 1.3, 1.3, 0.5, 0.5], sr * 2)                # the new voice is too soft, then too loud
    tone = np.sin(2 * np.pi * 220 * np.arange(len(level)) / sr)
    old = np.stack([tone * level] * 2, 1).astype(np.float32)
    new = (tone * (level * off + 0.0005)).astype(np.float32)                    # with a little noise in the pause
    out = follow(new, sr, old)
    rms = lambda x: float(np.sqrt(np.mean(x ** 2)))
    for start in (1, 7.2, 11):
        part = slice(int(start * sr), int((start + 1.5) * sr))
        assert abs(20 * np.log10(rms(out[part]) / rms(old[part, 0]))) < 1.0
    pause = slice(int(4.7 * sr), int(5.3 * sr))
    assert rms(out[pause]) < 0.002                                              # the pause is not turned up
    assert follow(new[:100], sr, old[:100]).shape == (100,)
    assert np.isfinite(follow(new, sr, np.zeros_like(old))).all()


def test_a_card_that_passed_the_check_gets_the_better_quality(tmp_path, monkeypatch):
    import json
    from services import hardware_detect, revoice
    monkeypatch.setattr(hardware_detect, "get_profile", lambda: type("P", (), {"torch_device": "cpu"}))
    monkeypatch.setenv("AMS_SEEDVC_DIR", str(tmp_path))
    assert (revoice.default_steps(), revoice.preview_steps()) == (10, 10)
    f = tmp_path / "models" / "onnx"
    f.mkdir(parents=True)
    for v, steps in (({"diffusion": True, "cost": 40}, 25), ({"diffusion": True, "cost": 500}, 10), ({"diffusion": False, "cost": 40}, 10)):
        (f / "verdict.json").write_text(json.dumps(v))
        assert (revoice.default_steps(), revoice.preview_steps()) == (steps, steps)


def test_cancel_works_while_the_card_is_prepared(tmp_path, monkeypatch):
    import time
    import pytest
    from services import revoice
    c = revoice.Converter()
    stopped = []
    monkeypatch.setattr(c, "stop", lambda: stopped.append(1))

    def start(report, _cancelled=None):                                          # waits for the worker, which is ended by stop()
        t = time.time()
        while not stopped:
            assert time.time() - t < 10
            time.sleep(0.05)
        raise RuntimeError("The voice exchange stopped while loading (see the log).")
    monkeypatch.setattr(c, "_start", start)
    with pytest.raises(RuntimeError, match="Cancelled"):
        c.convert(str(tmp_path / "a.wav"), str(tmp_path / "b.wav"), "c", 10, False, lambda *a: None, lambda: True)


def test_auto_quality_is_chosen_after_the_card_was_checked(tmp_path, monkeypatch):
    """the first voice exchange after an update used 10 steps, although the card passed its check a minute later"""
    import io
    import json
    import types
    from services import revoice
    c, checked = revoice.Converter(), []
    monkeypatch.setattr(revoice, "quick_card", lambda: bool(checked))
    monkeypatch.setattr(revoice, "reference_clip", lambda t: t)
    sent = io.StringIO()

    def start(report, _cancelled=None):
        checked.append(1)
        c.proc = types.SimpleNamespace(stdin=sent, stdout=io.StringIO('{"done": true, "file": "b.wav"}\n'), poll=lambda: None)
    monkeypatch.setattr(c, "_start", start)
    assert c.convert("a.wav", "t.wav", "b.wav", revoice.default_steps, False, lambda *a: None, lambda: False) == "b.wav"
    assert json.loads(sent.getvalue())["steps"] == 25


def test_the_marked_part_is_taken_and_must_have_singing():
    import pytest
    from services import revoice
    v = np.zeros((40 * 100, 2), np.float32)
    v[2000:3000] = 0.3
    assert revoice.marked_excerpt(v, 100, (20, 28)) == (2000, 2800)
    assert revoice.marked_excerpt(v, 100, (29.5, 29.6)) == (2950, 3250)      # at least 3 s
    assert revoice.marked_excerpt(v, 100, (5, 60)) == (500, 3500)            # at most 30 s
    with pytest.raises(RuntimeError, match="no singing"):
        revoice.marked_excerpt(v, 100, (0, 10))
