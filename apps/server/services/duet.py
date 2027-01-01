"""A man and a woman in one song: who sings which part of the lyrics, told to the music model in its own way.

ACE-Step knows duets: in its own examples the tags of the lyrics say who sings ("[Verse 1 - Male]", "[Verse 2 - Female]",
"[Chorus - Both]") and the style says that it is a duet.

The voice of a part is one string: the id of a voice, "model:male" / "model:female" for the music model's own singer, several
of them joined with "+" when they sing together, and "" for the singer of the song.
"""
from __future__ import annotations

import re

MODEL = "model:"
_TAG = re.compile(r"^(\s*\[)([^\]]+)(\]\s*)$")
RAP = re.compile(r"\b(?:rap|raps|rapped|rapping|rapper)\b", re.I)
_SAID = re.compile(r"\b(?:(female|woman|girl)|(male|man|boy)|(both|duet|together))\b", re.I)


def team(voice: str) -> list[str]:
    """everybody who sings a part; the music model's own singer as "" """
    return list(dict.fromkeys("" if v.startswith(MODEL) else v for v in (voice or "").split("+")))


def voices(parts: list[str], singer: str = "") -> list[str]:
    """every voice that the song is changed into, in the order in which they come"""
    return list(dict.fromkeys(v for p in parts for v in team(p or singer) if v))


def said(name: str) -> str:
    """who sings according to the name of a part: 'male', 'female', 'both' or '' ("Verse 2 - Female" -> 'female')"""
    who = {"female" if f else "male" if m else "both" for f, m, _ in _SAID.findall(name)}
    return "" if not who else who.pop() if len(who) == 1 else "both"


def label(who: str, text: str) -> str:
    """the words for the tag: "Male", or "Male Rap" when the text says so"""
    return who.capitalize() + (" Rap" if RAP.search(text) else "")


def singers(names: list[str], parts: list[str], singer: str, gender_of) -> list[str]:
    """For every part 'male', 'female', 'both' or '' (nobody said): how the music model has to sing it. `gender_of`: voice -> gender.
    A part that is sung together by changed voices is sung by one singer: two at once cannot be changed into another voice."""
    out = []
    for k, name in enumerate(names):
        who = parts[k] if k < len(parts) and parts[k] else singer
        if not who:
            out.append(said(name))
            continue
        members = who.split("+")
        own = [m[len(MODEL):] for m in members if m.startswith(MODEL)]
        sexes = {gender_of(m) for m in members if not m.startswith(MODEL)}
        # a man and a woman together: the woman leads, as in the other choruses; the man gets it an octave lower (revoice.together_shift)
        out.append("both" if len(own) == len(members) > 1 else own[0] if own else "female" if {"male", "female"} <= sexes else gender_of(members[0]))
    return out


def is_duet(who: list[str]) -> bool:
    return "both" in who or {"male", "female"} <= set(who)


def tagged(lyrics: str, who: list[str]) -> str:
    """The lyrics with the singer in the tag of every part that has words, as the music model knows it"""
    from services.sections import blocks
    lines = lyrics.splitlines()
    for (at, _), w in zip((b for b in blocks(lyrics) if b[1]), who):
        m = _TAG.match(lines[at]) if at is not None else None
        if m and w:
            name = re.sub(r"\b(?:lead )?(?:vocals?|voices?|singers?)\b", "", m.group(2), flags=re.I)
            name = re.sub(r"\s*[-–—:,|]\s*$", "", re.sub(r"\s{2,}", " ", RAP.sub("", _SAID.sub("", name)))).strip()
            lines[at] = f"{m.group(1)}{name + ' - ' if name else ''}{label(w, m.group(2))}{m.group(3)}"
    return "\n".join(lines)


def style(who: list[str]) -> str:
    """the words for the style prompt"""
    return "duet, male and female lead vocals trading verses" + (", both singing together in the chorus" if "both" in who else "")
