"""ACE-Step 1.5 with several takes: when memory runs out part way, the rest is made by a fresh worker."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from services import music_engines  # noqa: E402


def test_memory_error_restarts_for_the_remaining_takes(monkeypatch):
    calls = []

    def fake_run(song, wav, on_stage, on_step, on_proc, log, on_warning, more, on_done):
        outs = [wav] + [m["out"] for m in more]
        calls.append(outs)
        # first run: 3 takes finish, then the 4th runs out of memory
        n = 3 if len(calls) == 1 else len(outs)
        for k in range(n):
            on_done(k, 60.0 + k)
        if n < len(outs):
            raise RuntimeError("ACE-Step 1.5 failed: RuntimeError: [enforce fail at alloc_cpu.cpp:117] DefaultCPUAllocator: not enough memory")
        return 60.0

    monkeypatch.setattr(music_engines, "_run_ace15", fake_run)
    got, warnings = [], []
    secs = music_engines.generate_ace15({"seed": 1}, "a.wav", more=[{"seed": 2, "out": "b.wav"}, {"seed": 3, "out": "c.wav"}, {"seed": 4, "out": "d.wav"}],
                                        on_done=lambda i, s: got.append(i), on_warning=warnings.append, log=lambda *_: None)
    assert secs == 60.0
    assert got == [0, 1, 2, 3]
    assert calls[1] == ["d.wav"] and warnings


def test_other_errors_are_not_retried(monkeypatch):
    def fake_run(song, wav, *a):
        raise RuntimeError("ACE-Step 1.5 failed: bad lyrics")
    monkeypatch.setattr(music_engines, "_run_ace15", fake_run)
    try:
        music_engines.generate_ace15({"seed": 1}, "a.wav", log=lambda *_: None)
    except RuntimeError as e:
        assert "bad lyrics" in str(e)
    else:
        raise AssertionError("should fail")


def test_a_song_that_is_not_a_number_is_made_again_in_full_precision(monkeypatch):
    """float16 overflows on NVIDIA cards before the RTX 30 series (issue #471)"""
    songs, warnings = [], []

    def fake_run(song, wav, on_stage, on_step, on_proc, log, on_warning, more, on_done):
        songs.append(song)
        if not song.get("full_precision"):
            raise RuntimeError("ACE-Step 1.5 failed: Generation produced NaN or Inf latents (dtype=torch.float16)")
        on_done(0, 60.0)
        return 60.0
    monkeypatch.setattr(music_engines, "_run_ace15", fake_run)
    assert music_engines.generate_ace15({"seed": 1}, "a.wav", on_warning=warnings.append, log=lambda *_: None) == 60.0
    assert len(songs) == 2 and len(warnings) == 1


def test_full_precision_is_tried_only_once(monkeypatch):
    calls = []

    def fake_run(song, *_a):
        calls.append(song)
        raise RuntimeError("Generation produced NaN or Inf latents")
    monkeypatch.setattr(music_engines, "_run_ace15", fake_run)
    try:
        music_engines.generate_ace15({"seed": 1}, "a.wav", log=lambda *_: None)
    except RuntimeError as e:
        assert "NaN" in str(e)
    else:
        raise AssertionError("should fail")
    assert len(calls) == 2


def test_the_handler_takes_float32_in_the_place_of_float16():
    import types

    from services.ace15_worker import full_precision
    torch = types.SimpleNamespace(float16="f16", float32="f32", bfloat16="bf16")

    class Handler:
        def __init__(self):
            self.dtype = "f32"

        def initialize_service(self):
            self.dtype = "f16"
    h = full_precision(Handler, torch)()
    h.initialize_service()
    assert h.dtype == "f32"
    h.dtype = "bf16"
    assert h.dtype == "bf16"
