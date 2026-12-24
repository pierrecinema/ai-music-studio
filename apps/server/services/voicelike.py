"""How much do sung files sound like a person? Run by services/voicefit.py in the singer's Python environment, on the processor.

argv: <Seed-VC code dir> <models dir> <recording of the person> <file> [<file> ...]
stdout: one line of JSON, [[likeness, harmonic part], ...] in the order of the files, or {"error": ...}

Likeness: cosine of the speaker embeddings (CAMPPlus, the model the voice exchange has already), about 0.3 to 0.4 for a stranger of
the same sex and 0.7 to 0.8 for a good exchange. Harmonic part: the share of clean tone, which falls when singing gets hoarse.
"""
import json
import os
import sys


def main() -> None:
    repo, models, person, files = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]
    sys.path.insert(0, repo)
    import librosa
    import numpy as np
    import soundfile as sf
    import torch
    import torchaudio
    from modules.campplus.DTDNN import CAMPPlus
    torch.set_num_threads(max(1, min(4, (os.cpu_count() or 4) // 2)))
    net = CAMPPlus(feat_dim=80, embedding_size=192)
    net.load_state_dict(torch.load(os.path.join(models, "campplus", "campplus_cn_common.bin"), map_location="cpu", weights_only=True))
    net.eval()

    def read(path: str, rate: int):
        x, sr = sf.read(path, dtype="float32", always_2d=True)
        return torchaudio.functional.resample(torch.from_numpy(x.mean(1).copy())[None], sr, rate)

    def embed(path: str):
        f = torchaudio.compliance.kaldi.fbank(read(path, 16000), num_mel_bins=80, dither=0, sample_frequency=16000)
        with torch.no_grad():
            v = net((f - f.mean(0, keepdim=True))[None])[0].numpy()
        return v / (np.linalg.norm(v) + 1e-9)

    who, out = embed(person), []
    for p in files:
        x = read(p, 22050)[0].numpy()
        out.append([round(float(who @ embed(p)), 4), round(float((librosa.effects.harmonic(x, margin=2) ** 2).sum() / ((x ** 2).sum() + 1e-9)), 4)])
    print(json.dumps(out), flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # noqa: BLE001
        print(json.dumps({"error": f"{type(e).__name__}: {e}"}), flush=True)
