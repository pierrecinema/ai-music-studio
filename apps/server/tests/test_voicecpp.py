"""The voice exchange over Vulkan (audio.cpp) with a stand-in program: progress, failures, cancel."""
import os
import sys

import pytest

from services import revoice, voicecpp as v

pytestmark = pytest.mark.skipif(sys.platform == "win32", reason="the stand-in program is a shell script")


@pytest.fixture
def card(tmp_path, monkeypatch):
    monkeypatch.setenv("AMS_SEEDVC_DIR", str(tmp_path))
    monkeypatch.setattr(v, "_cuda", lambda: False)
    monkeypatch.setattr(v, "MODEL_BYTES", 3)
    (tmp_path / "cpp").mkdir()
    (tmp_path / "cpp" / "build.txt").write_text(v.BUILD)
    (tmp_path / "models" / "cpp").mkdir(parents=True)
    (tmp_path / "models" / "cpp" / v.MODEL).write_bytes(b"abc")
    (tmp_path / "in.wav").write_bytes(b"song")
    (tmp_path / "ref.wav").write_bytes(b"voice")

    def program(body: str):
        f = tmp_path / "cpp" / "audiocpp_cli"
        f.write_text("#!/bin/sh\necho \"$@\" > args.txt\nwhile [ $# -gt 0 ]; do case $1 in --out) out=$2;; --audio) in=$2;; esac; shift; done\n" + body)
        f.chmod(0o755)

    def go(cancelled=lambda: False):
        steps = []
        out = v.convert(str(tmp_path / "in.wav"), str(tmp_path / "ref.wav"), str(tmp_path / "ö out.wav"), 2, False, lambda i, n: steps.append((i, n)), cancelled, -12)
        return out, steps
    return tmp_path, program, go


def test_steps_result_and_nothing_left_behind(card):
    d, program, go = card
    assert not v.ready()
    program('echo "[STEP] 1 2"; echo "[STEP] 2 2"; cp "$in" "$out"\n')
    assert v.ready() and revoice.quick_card()
    out, steps = go()
    assert steps == [(1, 2), (2, 2)] and open(out, "rb").read() == b"song" and v.failures() == 0
    args = (d / "args.txt").read_text()
    assert "--backend vulkan" in args and "semitone_shift=-12" in args and str(d) not in args      # relative names only
    assert not [x for x in (d / "cpp").iterdir() if x.name.startswith("run-")]


def test_an_old_program_is_not_used(card):
    d, program, _ = card
    program("exit 0\n")
    assert v.installed()
    (d / "cpp" / "build.txt").unlink()                                          # 1.0.169: lost the rhythm after 30 s
    assert not v.installed() and not v.ready()


def test_the_builds_belong_together():
    import re
    from pathlib import Path
    root = Path(__file__).resolve().parents[3]
    assert re.search(r"BUILD: (\d+)", (root / ".github/workflows/audiocpp.yml").read_text(encoding="utf-8"))[1] == v.BUILD
    assert f"VOICECPP_BUILD = '{v.BUILD}'" in (root / "apps/desktop/src/main/voicecpp.ts").read_text(encoding="utf-8")


def test_after_two_failures_the_processor_does_it(card):
    _, program, go = card
    program("echo 'vk::DeviceLostError'; exit 1\n")
    for n in (1, 2):
        with pytest.raises(RuntimeError, match="DeviceLost"):
            go()
        assert v.failures() == n
    assert not v.ready()


def test_cancel_is_no_failure(card):
    _, program, go = card
    program("exec sleep 20\n")
    with pytest.raises(RuntimeError, match="Cancelled"):
        go(lambda: True)
    assert v.failures() == 0 and v.ready()


def test_a_stuck_card_is_noticed(card, monkeypatch):
    _, program, go = card
    monkeypatch.setattr(v, "STALL_STEP", 1.0)
    program('echo "[STEP] 1 2"; exec sleep 60\n')
    with pytest.raises(RuntimeError, match="no progress"):
        go()
    assert v.failures() == 1


def test_a_stuck_card_gets_a_second_try(card, monkeypatch):
    d, program, _ = card
    monkeypatch.setattr(v, "STALL_STEP", 1.0)
    program('echo "[STEP] 1 2"\nif [ ! -f once ]; then touch once; exec sleep 60; fi\necho "[STEP] 2 2"; cp "$in" "$out"\n')
    monkeypatch.setattr(revoice, "reference_clip", lambda t: t)
    texts = []
    revoice.Converter().convert(str(d / "in.wav"), str(d / "ref.wav"), str(d / "o.wav"), 2, False, lambda t, f=None: texts.append(t), lambda: False)
    assert (d / "o.wav").read_bytes() == b"song" and any("once more" in t for t in texts) and v.failures() == 0


def test_the_song_goes_on_with_the_processor(card, monkeypatch):
    d, program, _ = card
    program("exit 3\n")
    c, texts = revoice.Converter(), []
    monkeypatch.setattr(revoice, "reference_clip", lambda t: t)

    def start(report, _cancelled=None):
        raise RuntimeError("the processor's turn")
    monkeypatch.setattr(c, "_start", start)
    with pytest.raises(RuntimeError, match="processor's turn"):
        c.convert(str(d / "in.wav"), str(d / "ref.wav"), str(d / "o.wav"), 10, False, lambda t, f=None: texts.append(t), lambda: False)
    assert any("failed" in t for t in texts) and v.failures() == 1
