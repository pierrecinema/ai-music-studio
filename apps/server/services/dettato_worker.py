"""Runs Dettato (services/dettato_midi.py) in a process of its own: its memory is free again afterwards, and it can be stopped at any time.
Arguments: the sound (WAV), the file for the result (JSON). Says how far it is on lines that start with "@"."""
import json
import sys

sys.path.pop(0)      # this folder: its files must not hide installed packages


def say(part: str, fraction: float) -> None:
    print(f"@{part} {max(0.0, min(1.0, fraction)):.3f}", flush=True)


def run(path: str, device: str) -> dict:
    from dettato import Dettato
    m = Dettato.from_pretrained(device)
    windows, group, drums = m.transcriber.windows, m.grouper.group, m.drums.transcribe
    import soundfile as sf
    length = sf.info(path).duration * 16000

    def listening(*a, **k):
        for out in windows(*a, **k):
            say("notes", out[0][-1] / length)
            yield out

    def sorting(*a, **k):
        say("tracks", 0)
        return group(*a, **k)

    def drumming(*a, **k):
        say("drums", 0)
        return drums(*a, **k)

    m.transcriber.windows, m.grouper.group, m.drums.transcribe = listening, sorting, drumming
    say("notes", 0)
    r = m.transcribe(path)
    return {"device": device, "tracks": [{"name": t.name, "program": int(t.program), "drums": bool(t.is_drum), "notes": [[float(v) for v in n] for n in t.notes]} for t in r.tracks]}


def main() -> None:
    import torch
    path, out = sys.argv[1:3]
    device = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
    try:
        r = run(path, device)
    except RuntimeError as e:                                             # too little graphics memory, or something this card cannot do
        if device == "cpu":
            raise
        print(f"{device}: {str(e)[:300]}; on the processor instead", flush=True)
        r = run(path, "cpu")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(r, f)


if __name__ == "__main__":
    main()
