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
