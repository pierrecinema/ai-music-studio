from types import SimpleNamespace

from services.music_engines import _plain_text_features


def test_text_features_of_old_and_new_transformers():
    for answer in ("tensor", SimpleNamespace(pooler_output="tensor")):
        enc = SimpleNamespace(get_text_features=lambda *a, answer=answer, **k: answer)
        _plain_text_features(enc)
        assert enc.get_text_features([1], attention_mask=[1]) == "tensor"
