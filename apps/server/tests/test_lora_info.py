"""The trigger word of a LoRA (services/lora_info.py)."""
import json

import pytest

from services import lora_info as li


def test_the_word_is_found_in_the_ways_makers_write_it():
    assert li.find_trigger("# Techno\n- **Trigger word:** `roti-t3kn0` (must appear in the prompt)") == "roti-t3kn0"
    assert li.find_trigger("Trigger word: **`ys_trance90s`** (put it first in the caption).") == "ys_trance90s"
    assert li.find_trigger("* **Adapter Trigger Tag:** &#x60;afroNaijaOldaStyle&#x60;") == "afroNaijaOldaStyle"
    assert li.find_trigger("Trigger word: `none`\nRun `python app.py`") == "" and li.find_trigger("a LoRA for `rock`") == ""


def test_the_files_of_the_lora_come_before_its_page(tmp_path):
    asked = []
    page = lambda repo: asked.append(repo) or "Trigger: `abc_1`"  # noqa: E731
    d = tmp_path / "owner__repo__name"
    d.mkdir()
    entry = {"path": str(d)}
    assert li.trigger_word(entry, page) == "abc_1" == li.trigger_word(entry, page) and asked == ["owner/repo"]        # asked once
    (d / "x.metadata.json").write_text(json.dumps({"inference": {"primary_trigger_word": "own-word"}}))
    assert li.trigger_word(entry, page) == "own-word" and len(asked) == 1
    own = tmp_path / "mine"
    own.mkdir()
    assert li.trigger_word({"path": str(own)}, page) == "" and len(asked) == 1                                        # nothing to ask for
    assert li.trigger_word({"path": str(own), "source": "huggingface:a/b"}, lambda r: 1 / 0) == "" and not (own / li.KEPT).exists()


def test_the_word_is_added_once():
    assert li.with_trigger("dark techno", "t3kn0") == "t3kn0, dark techno" and li.with_trigger("T3KN0, dark", "t3kn0") == "T3KN0, dark"
    assert li.with_trigger("dark", "") == "dark"


def test_the_engine_gets_the_folder_and_the_word(tmp_path, monkeypatch):
    pytest.importorskip("fastapi")
    from pathlib import Path

    from api.routes import music_gen as mg
    d = tmp_path / "loras" / "techno-xl-v1"
    d.mkdir(parents=True)
    (d / "techno-xl-v1.safetensors").write_bytes(b"weights")
    (d / "adapter_config.json").write_text("{}")
    (d / "techno-xl-v1.metadata.json").write_text(json.dumps({"inference": {"primary_trigger_word": "t3kn0"}}))
    monkeypatch.setattr(mg, "LORA_DIR", tmp_path / "loras")
    monkeypatch.setattr(mg, "LORA_INDEX", tmp_path / "loras" / "index.json")
    req = mg.GenerateMusicRequest(engine="ace-step-cpp-xl", prompt="x", loras=[{"id": "techno-xl-v1", "strength": 1.0}])
    lora = mg._ace15_lora(req, [])
    assert lora["lora_word"] == "t3kn0" and lora["lora_scale"] == 1.0
    assert (Path(lora["lora_path"]) / "adapter_model.safetensors").read_bytes() == b"weights"      # the one name the engines look for
    assert [x["id"] for x in mg._scan_loras()] == ["techno-xl-v1"]                                  # the copy does not appear in the list
