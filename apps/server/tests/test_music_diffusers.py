from types import SimpleNamespace

import pytest

from services.music_engines import _next_token_kwargs, _plain_text_features, _repair_dr


def test_text_features_of_old_and_new_transformers():
    for answer in ("tensor", SimpleNamespace(pooler_output="tensor")):
        enc = SimpleNamespace(get_text_features=lambda *a, answer=answer, **k: answer)
        _plain_text_features(enc)
        assert enc.get_text_features([1], attention_mask=[1]) == "tensor"


def test_audioldm2_gets_the_method_transformers_5_dropped():
    torch = pytest.importorskip("torch")
    new = SimpleNamespace()
    _next_token_kwargs(new)
    kw = new._update_model_kwargs_for_generation(None, {"attention_mask": torch.ones((2, 3))})
    assert kw["attention_mask"].shape == (2, 4)
    old = SimpleNamespace(_update_model_kwargs_for_generation="own")
    _next_token_kwargs(old)
    assert old._update_model_kwargs_for_generation == "own"


def test_diffrhythm_replaces_only_the_wrong_library(tmp_path, monkeypatch):
    calls = []
    monkeypatch.setattr("subprocess.run", lambda cmd, **k: calls.append(cmd) or SimpleNamespace(returncode=0))
    site = tmp_path / "Lib" / "site-packages"
    py = str(tmp_path / "Scripts" / "python.exe")
    (site / "py3langid-0.3.0.dist-info").mkdir(parents=True)
    _repair_dr(py, lambda t: None)
    assert not calls
    (site / "py3langid-0.4.0.dist-info").mkdir()
    _repair_dr(py, lambda t: None)
    assert calls[0][-1] == "py3langid==0.3.0"
