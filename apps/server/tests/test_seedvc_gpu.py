import sys
import types

import numpy as np
import pytest

from services import seedvc_gpu as g


@pytest.mark.parametrize("n", [g.PIECE, g.PIECE + 1, 320, 352, 1000, 2580])
def test_pieces_cover_everything_once_and_keep_the_edges_away(n):
    p, done = g.pieces(n), 0
    for a, start, end in p:
        assert start == done and end > start and 0 <= a and a + g.PIECE <= n
        assert start == 0 or start - a >= g.EDGE
        assert end == n or a + g.PIECE - end >= g.EDGE
        done = end
    assert done == n


def test_the_ways_to_a_card(monkeypatch):
    monkeypatch.delenv("AMS_SEEDVC_ORT", raising=False)
    monkeypatch.setattr(g.sys, "platform", "win32")
    monkeypatch.setattr(g.sys, "version_info", (3, 11, 9))
    assert g.ways() == []                                                       # it crashed a graphics driver: audio.cpp does it there
    monkeypatch.setenv("AMS_SEEDVC_ORT", "directml")
    assert g.ways() == ["directml"]
    monkeypatch.delenv("AMS_SEEDVC_ORT")
    monkeypatch.setattr(g.sys, "platform", "linux")
    monkeypatch.setattr(g.glob, "glob", lambda p: ["/dev/dri/renderD128"])
    assert g.ways() == ["vulkan"]
    monkeypatch.setattr(g.sys, "version_info", (3, 10, 9))                      # no Vulkan package for it
    assert g.ways() == []
    monkeypatch.setattr(g.sys, "platform", "darwin")
    assert g.ways() == [] and g.switch_on("est", "voc", "/nowhere/onnx") == ("est", "voc")
    monkeypatch.setattr(g.sys, "platform", "win32")
    monkeypatch.setenv("AMS_SEEDVC_ORT", "off")
    assert g.ways() == []


def test_the_parts_are_fetched_once_and_a_failure_waits_for_another_day(tmp_path, monkeypatch):
    monkeypatch.setattr(g, "ways", lambda: ["directml", "vulkan"])
    calls = []

    def pip(cmd, **kw):
        assert kw["stdin"] == g.subprocess.DEVNULL and kw["stdout"] is not None                                          # never into the answers of the worker
        to = cmd[cmd.index("--target") + 1]
        calls.append(to)
        bad = "vulkan" in to
        if not bad:
            import os
            os.makedirs(to)
        return types.SimpleNamespace(returncode=int(bad), stdout="no internet")
    monkeypatch.setattr(g.subprocess, "run", pip)
    notes = []
    assert g.fetch(str(tmp_path), notes.append) == ["tools", "directml"] and len(calls) == 3
    assert notes[0].startswith("preparing") and any("no internet" in n for n in notes)
    assert g.fetch(str(tmp_path), notes.append) == ["tools", "directml"] and len(calls) == 3
    monkeypatch.setattr(g, "installed", lambda w: w == "vulkan")                  # already in the environment: nothing to fetch
    assert g.fetch(str(tmp_path / "new"), notes.append, ["vulkan"]) == ["vulkan"] and len(calls) == 3


def test_the_processor_goes_on_when_the_card_stops():
    notes = []
    d = g.Diffusion("none.onnx", ("DmlExecutionProvider", {}), lambda *a: "processor", notes.append)
    d.run = lambda *a: (_ for _ in ()).throw(RuntimeError("device removed"))
    assert d(1, 2, 3, 4, 5, 6) == "processor" and "device removed" in notes[0]
    d.run = lambda *a: pytest.fail("the card is not tried again")
    assert d(1, 2, 3, 4, 5, 6) == "processor"


def _check():
    c = {"x": np.zeros((2, 4, 256), np.float32), "cpu_dit": np.float64(1.0), "cpu_long": np.float64(10.0), "cpu_voc": np.float64(5.0)}
    return {**c, "out_dit": np.full(50, 1.0), "out_long": np.full(90, 2.0), "out_voc": np.full(50, 0.5)}


def _card(dit=1.0, voc=0.5, dit_time=1.0, voc_time=1.0, long=2.0):
    return {"dit": np.full(50, dit), "dit_long": np.full(90, long), "voc": np.full(50, voc), "dit_time": dit_time, "voc_time": voc_time}


def test_only_a_right_and_quicker_card_is_used():
    j = lambda **k: (lambda r: (r["diffusion"], r["vocoder"]))(g.judge("vulkan", _card(**k), _check()))          # noqa: E731
    assert j() == (True, True)
    assert j(long=2.2) == (False, True)                                          # right only for short pieces
    assert j(dit=1.1) == (False, True) and j(voc=float("nan")) == (True, False)
    assert j(dit_time=9.0, voc_time=4.5) == (False, False)
    assert g.judge("vulkan", {}, _check())["diffusion"] is False                 # the driver crashed at once
    r = _card()
    del r["dit_time"], r["voc"], r["voc_time"]
    r["voc_error"] = "out of memory"
    assert not g.judge("directml", r, _check())["diffusion"]


def test_the_quicker_way_has_the_lower_cost():
    a, b = g.judge("directml", _card(dit_time=4.0), _check()), g.judge("vulkan", _card(dit_time=2.0, voc_time=2.0), _check())
    assert b["cost"] < a["cost"] < a["processor"]


def test_a_card_that_was_no_use_is_not_tried_again(tmp_path, monkeypatch):
    import json
    monkeypatch.setattr(g, "ways", lambda: ["vulkan"])
    monkeypatch.setattr(g, "export_diffusion", lambda *a: pytest.fail("not tried again"))
    f = tmp_path / "onnx"
    f.mkdir()
    (f / "verdict.json").write_text(json.dumps({"stamp": [3], "way": "", "diffusion": False, "vocoder": False}))
    notes = []
    assert g.switch_on("est", "voc", str(f), notes.append) == ("est", "voc") and "not used" in notes[0]


@pytest.mark.parametrize("first,tried", [(1.0, ["directml"]), (9.0, ["directml", "vulkan"])])
def test_vulkan_is_only_tried_when_directx_is_not_clearly_quicker(tmp_path, monkeypatch, first, tried):
    torch = pytest.importorskip("torch")
    est = lambda x, *a: x                                                         # noqa: E731
    est.in_channels, est.style_as_token = 4, False
    est.cond_projection = types.SimpleNamespace(in_features=3, out_features=3)
    est.cond_x_merge_linear = types.SimpleNamespace(in_features=3 + 8 + 5)

    def voc(mel): return mel.mean(1)
    voc.h = types.SimpleNamespace(num_mels=4)
    monkeypatch.setattr(g, "_timed", lambda f, *a: (f(*a), 10.0))

    def run(cmd, **kw):
        assert kw["timeout"] <= 180
        c = dict(np.load(cmd[-2]))
        t = first if "directml" in cmd else 2.0
        np.savez(cmd[-1], dit=c["out_dit"], dit_long=c["out_long"], dit_time=t, voc=c["out_voc"], voc_time=t)
    monkeypatch.setattr(g.subprocess, "run", run)
    got = g.compare(est, voc, str(tmp_path), "parts", "a", "b", iter(["directml", "vulkan"]), print)
    assert got["tried"] == tried and got["way"] == tried[-1] and torch
    assert not list(tmp_path.iterdir())                                          # nothing is left behind

    def crash(cmd, **kw):
        raise SystemExit                                                         # the PC or the program goes down in the middle
    monkeypatch.setattr(g.subprocess, "run", crash)
    with pytest.raises(SystemExit):
        g.compare(est, voc, str(tmp_path), "parts", "a", "b", iter(["vulkan"]), print)
    monkeypatch.setattr(g.subprocess, "run", lambda *a, **k: pytest.fail("not again"))
    assert g.compare(est, voc, str(tmp_path), "parts", "a", "b", iter(["vulkan"]), print)["way"] == ""
