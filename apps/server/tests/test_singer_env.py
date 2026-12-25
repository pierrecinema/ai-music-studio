"""The repair of the singer's environment (issue #489)."""
import os
import sys
import types

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from services import singer_env  # noqa: E402


@pytest.mark.parametrize("layout", ["Lib/site-packages", "lib/python3.12/site-packages"])
@pytest.mark.parametrize("numpy,torch,wrong", [("2.5.5", "2.2.2+cu121", True), ("1.26.4", "2.2.2", False), ("2.5.5", "2.7.1", False)])
def test_only_the_wrong_pair_is_repaired(tmp_path, monkeypatch, layout, numpy, torch, wrong):
    libs = tmp_path / layout
    for name in (f"numpy-{numpy}", f"torch-{torch}"):
        (libs / f"{name}.dist-info").mkdir(parents=True)
    python = tmp_path / "bin" / "python"
    monkeypatch.setenv("AMS_SINGER_PYTHON", str(python))
    calls, notes = [], []
    monkeypatch.setattr(singer_env.subprocess, "run", lambda cmd, **k: calls.append(cmd) or types.SimpleNamespace(returncode=0))
    singer_env.repair(notes.append)
    assert calls == ([[str(python), "-m", "pip", "install", "numpy<2", "contourpy<1.4"]] if wrong else [])
    assert len(notes) == int(wrong)


def test_a_failed_repair_does_not_stop_anything(monkeypatch):
    def fail(*_a, **_k):
        raise OSError("no internet")
    monkeypatch.setenv("AMS_SINGER_PYTHON", "/x/bin/python")
    monkeypatch.setattr(singer_env, "broken", lambda _p: True)
    monkeypatch.setattr(singer_env.subprocess, "run", fail)
    singer_env.repair()
