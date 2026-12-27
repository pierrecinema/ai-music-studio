"""The repairs of the singer's environment: NumPy (issue #489) and PyTorch for RTX 50 cards."""
import os
import sys
import types

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from services import singer_env  # noqa: E402

GB = 1024 ** 3


@pytest.fixture
def env(tmp_path, monkeypatch):
    """an environment with these packages; returns the pip commands and the notes of a repair"""
    monkeypatch.setattr(singer_env, "_torch_failed", False)
    monkeypatch.setattr(singer_env.shutil, "disk_usage", lambda _p: types.SimpleNamespace(free=50 * GB))
    monkeypatch.setenv("AMS_SINGER_PYTHON", str(tmp_path / "bin" / "python"))
    calls, notes = [], []

    def make(numpy, torch, cap=0.0, ok=True, layout="Lib/site-packages"):
        for name in (f"numpy-{numpy}", f"torch-{torch}"):
            (tmp_path / layout / f"{name}.dist-info").mkdir(parents=True)
        monkeypatch.setattr(singer_env, "_capability", lambda: cap)
        monkeypatch.setattr(singer_env, "_pip", lambda _py, args, *_a: calls.append(args) or ok)
        return calls, notes
    return make


@pytest.mark.parametrize("layout", ["Lib/site-packages", "lib/python3.12/site-packages"])
@pytest.mark.parametrize("numpy,torch,wrong", [("2.5.5", "2.2.2+cu121", True), ("1.26.4", "2.2.2", False), ("2.5.5", "2.7.1", False)])
def test_only_the_wrong_pair_is_repaired(env, layout, numpy, torch, wrong):
    calls, notes = env(numpy, torch, layout=layout)
    singer_env.repair(notes.append)
    assert calls == ([["install", "numpy<2", "contourpy<1.4"]] if wrong else []) and len(notes) == int(wrong)


@pytest.mark.parametrize("torch,cap,wrong", [("2.2.2+cu121", 12.0, True), ("2.2.2+cu121", 8.6, False), ("2.2.2+cu121", 0.0, False),
                                             ("2.2.2+cpu", 12.0, False), ("2.7.1+cu128", 12.0, False)])
def test_an_rtx_50_card_gets_its_pytorch(env, torch, cap, wrong):
    calls, notes = env("1.26.4", torch, cap)
    singer_env.repair(notes.append)
    assert [c[0] for c in calls] == (["download", "install"] if wrong else []) and len(notes) == int(wrong)
    if wrong:
        assert "torch==2.7.1" in calls[0] and calls[0][-1].endswith("/cu128") and "--no-index" in calls[1]


def test_a_failed_download_changes_nothing_and_is_not_tried_for_every_song(env):
    calls, _ = env("1.26.4", "2.2.2+cu121", 12.0, ok=False)
    singer_env.repair()
    singer_env.repair()
    assert [c[0] for c in calls] == ["download"]


def test_a_full_disk_is_said(env, monkeypatch):
    calls, notes = env("1.26.4", "2.2.2+cu121", 12.0)
    monkeypatch.setattr(singer_env.shutil, "disk_usage", lambda _p: types.SimpleNamespace(free=5 * GB))
    singer_env.repair(notes.append)
    assert not calls and "free disk space" in notes[0]


def test_cancel_stops_pip_and_may_try_again(env, monkeypatch, tmp_path):
    real = singer_env._pip
    env("1.26.4", "2.2.2+cu121", 12.0)
    waits = tmp_path / "waits"
    waits.write_text("#!/bin/sh\nexec sleep 30\n")
    waits.chmod(0o755)
    if os.name != "nt":
        assert real(str(waits), ["download"], 60, lambda: True) is False
    monkeypatch.setattr(singer_env, "_pip", lambda *_a: False)
    singer_env.repair(cancelled=lambda: True)
    assert singer_env._torch_failed is False


def test_a_failed_repair_does_not_stop_anything(env, monkeypatch):
    real = singer_env._pip
    env("2.5.5", "2.2.2+cu121")
    monkeypatch.setattr(singer_env, "_pip", real)            # there is no Python in this environment
    singer_env.repair()
