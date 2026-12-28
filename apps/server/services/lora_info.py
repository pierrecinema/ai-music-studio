"""What the maker of a LoRA says about it. Many LoRAs wake up only when a certain word is in the prompt (the trigger word, for example
"roti-t3kn0"): without it the song hardly changes. The word stands in the files next to the weights or on the page of the LoRA on Hugging Face."""
from __future__ import annotations

import html
import json
import re
from pathlib import Path

KEPT = "trigger.txt"            # next to the weights: what was found on the page (empty: nothing), so that it is asked for only once


def find_trigger(text: str) -> str:
    """the trigger word in a description, "" when none is named. Makers put it in backticks: Trigger word: `ys_trance90s`"""
    for line in html.unescape(text).splitlines():
        m = re.search(r"\btrigger\b[^`\n]{0,60}`([^`\n]{2,60})`", line, re.I)
        if m and m[1].strip(" ,.").lower() not in ("none", "n/a", ""):
            return m[1].strip(" ,.")
    return ""


def _from_metadata(f: Path) -> str:
    try:
        d = json.loads(f.read_text(encoding="utf-8")).get("inference") or {}
        return str(d.get("primary_trigger_word") or (d.get("trigger_words") or [""])[0] or "").strip()
    except Exception:  # noqa: BLE001 - another kind of file
        return ""


def _page(repo: str) -> str:
    import httpx
    with httpx.Client(timeout=10, follow_redirects=True, headers={"User-Agent": "AIMusicStudio"}) as c:
        r = c.get(f"https://huggingface.co/{repo}/raw/main/README.md")
        if r.status_code not in (200, 404):
            raise RuntimeError("HTTP %d" % r.status_code)
        return r.text if r.status_code == 200 else ""


def _repo(entry: dict) -> str:
    """the page a LoRA was downloaded from, as the app has noted it or as its file name says ("owner__repo__name")"""
    source = str(entry.get("source") or "")
    if source.startswith("huggingface:"):
        return source[len("huggingface:"):]
    parts = Path(entry["path"]).name.split("__")
    return f"{parts[0]}/{parts[1]}" if len(parts) >= 3 else ""


def trigger_word(entry: dict, page=_page) -> str:
    """the word that has to be in the prompt, "" when the LoRA has none or nothing is known about it"""
    p = Path(entry["path"])
    if p.is_dir():
        for f in sorted(p.glob("*metadata*.json")):
            if word := _from_metadata(f):
                return word
        for f in (p / KEPT, p / "README.md"):
            if f.is_file():
                text = f.read_text(encoding="utf-8", errors="replace")
                return text.strip() if f.name == KEPT else find_trigger(text)
    repo = _repo(entry)
    if not repo:
        return ""
    try:
        word = find_trigger(page(repo))
    except Exception:  # noqa: BLE001 - offline: asked again next time
        return ""
    if p.is_dir():
        try:
            (p / KEPT).write_text(word, encoding="utf-8")
        except OSError:
            pass
    return word


def with_trigger(caption: str, word: str) -> str:
    """the word in front of the prompt, once"""
    return caption if not word or word.lower() in caption.lower() else f"{word}, {caption}" if caption else word
