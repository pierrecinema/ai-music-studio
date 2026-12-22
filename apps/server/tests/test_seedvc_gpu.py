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


def test_no_directml_means_no_graphics_card(monkeypatch):
    ort = types.ModuleType("onnxruntime")
    ort.get_available_providers = lambda: ["CPUExecutionProvider"]
    monkeypatch.setitem(sys.modules, "onnxruntime", ort)
    monkeypatch.delenv("AMS_SEEDVC_ORT", raising=False)
    assert g.provider() is None and g.switch_on("est", "voc", "/nowhere") == ("est", "voc")
    ort.get_available_providers = lambda: ["DmlExecutionProvider", "CPUExecutionProvider"]
    assert g.provider()[0] == "DmlExecutionProvider"
    monkeypatch.setenv("AMS_SEEDVC_ORT", "off")
    assert g.provider() is None


def test_the_processor_goes_on_when_the_card_stops():
    notes = []
    d = g.Diffusion("none.onnx", ("DmlExecutionProvider", {}), lambda *a: "processor", notes.append)
    d.run = lambda *a: (_ for _ in ()).throw(RuntimeError("device removed"))
    assert d(1, 2, 3, 4, 5, 6) == "processor" and "device removed" in notes[0]
    d.run = lambda *a: pytest.fail("the card is not tried again")
    assert d(1, 2, 3, 4, 5, 6) == "processor"


class Out(np.ndarray):
    """as much of a tensor as faster() needs"""
    def float(self): return self
    def detach(self): return self
    def sqrt(self): return np.sqrt(self)


def out(v):
    return np.full(100, v, np.float32).view(Out)


def test_a_slow_or_wrong_card_is_not_used(monkeypatch):
    times = {}
    monkeypatch.setattr(g, "_timed", lambda f, *a: (f(*a), times[f.__name__]))

    def card(v):
        def run(): return out(v)
        return types.SimpleNamespace(run=run)

    def cpu(): return out(1.0)
    times.update(run=0.1, cpu=1.0)
    assert g.faster("x", card(1.0), cpu, (), print, 0.02)
    assert not g.faster("x", card(1.1), cpu, (), print, 0.02)                    # another result
    times.update(run=0.9)
    assert not g.faster("x", card(1.0), cpu, (), print, 0.02)                    # hardly quicker
    broken = types.SimpleNamespace(run=lambda: (_ for _ in ()).throw(RuntimeError("no")))
    assert not g.faster("x", broken, cpu, (), print, 0.02)


def test_a_card_that_crashed_the_program_twice_is_left_alone(tmp_path, monkeypatch):
    import json
    ort = types.ModuleType("onnxruntime")
    ort.__version__ = "1"
    monkeypatch.setitem(sys.modules, "onnxruntime", ort)
    monkeypatch.setitem(sys.modules, "torch", types.ModuleType("torch"))
    monkeypatch.setattr(g, "provider", lambda: "X")
    monkeypatch.setattr(g, "export_diffusion", lambda *a: pytest.fail("not tried again"))
    (tmp_path / "verdict.json").write_text(json.dumps({"stamp": [g.VERSION, "1", "X"], "tries": 2}))
    notes = []
    assert g.switch_on("est", "voc", str(tmp_path), notes.append) == ("est", "voc") and "stopped twice" in notes[0]
