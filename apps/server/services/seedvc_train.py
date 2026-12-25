"""Training of one voice for the voice exchange (Seed-VC, GPL-3): runs in the singer's Python environment, then ends.

argv: <Seed-VC code dir> <models dir> <recording of the voice> <trained.npz to write> <steps> <seconds the steps may take> <least steps>
      <seconds of singing at the start of the recording>
Answers on stdout, one JSON per line: {"stage": "load" | "listen" | "train"}, {"step": i, "of": n, "loss": x}, {"done": true} or {"error": ...}.

What is trained: small additions (LoRA, rank 16) to the diffusion model, services/voicetrain.py says how they are used. The
recording is cut into pieces; the model has to make each of them from its words and its pitch. The words are taken from a copy
whose voice is moved up or down, so that the model learns to take the sound of the voice from itself and not from the source
(the authors of Seed-VC do the same with another model). All of this is computed once, before the first step.
"""
from __future__ import annotations

import argparse
import json
import os
import random
import sys
import time
import traceback
import types

RANK, RATE, PIECE, FRAMES = 16, 1e-3, 6.0, 350
MOVES = (-5, -3, 3, 5)              # semitones
MANY = 10                           # from this many pieces on every piece is moved only up once and down once (it takes time)
SUNG_ENOUGH = 12.0                  # with so many seconds of singing every second step learns from it


def say(**kw) -> None:
    print(json.dumps(kw), flush=True)


def main() -> None:
    (repo, models, prompt, out), steps, limit, least = sys.argv[1:5], int(sys.argv[5]), float(sys.argv[6]), int(sys.argv[7])
    sung = float(sys.argv[8]) if len(sys.argv) > 8 else 0.0
    here = os.path.dirname(os.path.abspath(__file__))
    prompt, out = os.path.abspath(prompt), os.path.abspath(out)
    say(stage="load")
    sys.path.insert(0, repo)
    os.chdir(repo)
    dac = types.ModuleType("dac"); nn = types.ModuleType("dac.nn"); q = types.ModuleType("dac.nn.quantize")
    q.VectorQuantize = object
    sys.modules.update({"dac": dac, "dac.nn": nn, "dac.nn.quantize": q})
    import librosa
    import numpy as np
    import torch
    import torchaudio.compliance.kaldi as kaldi
    import yaml
    from transformers import WhisperModel
    orig = WhisperModel.from_pretrained.__func__

    def fp32(cls, *a, **k):
        k["torch_dtype"] = torch.float32
        return orig(cls, *a, **k)
    WhisperModel.from_pretrained = classmethod(fp32)
    # Apple's graphics cannot compute the complex numbers of the pitch detection in this PyTorch
    # ("Trying to convert ComplexFloat to the MPS backend", issue #481): a Mac uses the processor
    torch.backends.mps.is_available = lambda: False
    import inference as inf
    files = {("lj1995/VoiceConversionWebUI", "rmvpe.pt"): os.path.join(models, "rmvpe", "rmvpe.pt"),
             ("funasr/campplus", "campplus_cn_common.bin"): os.path.join(models, "campplus", "campplus_cn_common.bin")}

    def local(repo_id, model_filename="pytorch_model.bin", config_filename=None):
        p = files[(repo_id, model_filename)]
        return p if config_filename is None else (p, None)
    inf.load_custom_model_from_hf = local
    cfg = yaml.safe_load(open(os.path.join(models, "dit", "config_dit_mel_seed_uvit_whisper_base_f0_44k.yml"), encoding="utf-8"))
    cfg["model_params"]["vocoder"]["name"] = os.path.join(models, "bigvgan")
    cfg["model_params"]["speech_tokenizer"]["name"] = os.path.join(models, "whisper-small")
    cfg_path = os.path.join(models, "dit", "config-train.yml")
    with open(cfg_path, "w", encoding="utf-8") as f:
        yaml.safe_dump(cfg, f)
    model, words, pitch, vocoder, speaker, to_mel, _ = inf.load_models(argparse.Namespace(
        f0_condition=True, checkpoint=os.path.join(models, "dit", "DiT_seed_v2_uvit_whisper_base_f0_44k_bigvgan_pruned_ft_ema_v2.pth"),
        config=cfg_path, fp16=False, length_adjust=1.0, inference_cfg_rate=0.7, semi_tone_shift=0))
    del vocoder                                              # not needed here: room for the training
    dev = next(model.cfm.parameters()).device

    say(stage="listen")
    x, _ = librosa.load(prompt, sr=44100)
    n = int(PIECE * 44100)

    def cut(y):
        c = [y[i:i + n] for i in range(0, len(y), n)]
        if len(c) > 1 and len(c[-1]) < 2 * 44100:
            c[-2] = np.concatenate([c[-2], c.pop()])
        return c
    at = int(sung * 44100) if sung >= SUNG_ENOUGH else 0
    notes = cut(x[:at])
    parts = notes + cut(x[at:])
    data = []
    with torch.no_grad():
        for i, p in enumerate(parts, 1):
            w16 = torch.from_numpy(librosa.resample(p, orig_sr=44100, target_sr=16000)).float()[None].to(dev)
            mel = to_mel(torch.from_numpy(p).float()[None].to(dev))
            f0 = torch.from_numpy(np.asarray(pitch(w16[0], thred=0.03))).float()[None].to(dev)
            moved = [words(torch.from_numpy(librosa.effects.pitch_shift(w16[0].cpu().numpy(), sr=16000, n_steps=s)).float()[None].to(dev))
                     for s in (MOVES if len(parts) < MANY else (MOVES[i % 2], MOVES[2 + i % 2]))]
            fb = kaldi.fbank(w16, num_mel_bins=80, dither=0, sample_frequency=16000)
            style = speaker((fb - fb.mean(0, keepdim=True))[None])
            data.append((mel, torch.LongTensor([mel.size(2)]).to(dev), words(w16), f0, moved, style))
            say(stage="listen", part=i, parts=len(parts))

    class Added(torch.nn.Module):
        def __init__(self, layer):
            super().__init__()
            self.layer = layer
            self.A = torch.nn.Parameter(torch.randn(RANK, layer.in_features, device=dev) * 0.1 / RANK ** 0.5)
            self.B = torch.nn.Parameter(torch.zeros(layer.out_features, RANK, device=dev))

        def forward(self, y):
            return self.layer(y) + (y @ self.A.t()) @ self.B.t()

    torch.manual_seed(1)
    random.seed(1)
    for key in model:
        model[key].requires_grad_(False)
    est, added = model.cfm.estimator, {}
    for name in json.load(open(os.path.join(here, "seedvc_places.json"), encoding="utf-8")):
        parent, _, last = name.rpartition(".")
        owner = est.get_submodule(parent) if parent else est
        added[name] = Added(getattr(owner, last))
        setattr(owner, last, added[name])
    params = [p for a in added.values() for p in (a.A, a.B)]
    opt = torch.optim.AdamW(params, lr=RATE, betas=(0.9, 0.98), weight_decay=0.0)
    model.cfm.train()
    est.setup_caches(max_batch_size=1, max_seq_length=8192)

    say(stage="train")
    t0, losses = time.time(), []
    for i in range(1, steps + 1):
        sing, talk = data[:len(notes)], data[len(notes):]
        mel, length, own, f0, moved, style = random.choice(sing if sing and (i % 2 or not talk) else talk)
        with torch.no_grad():
            far = model.length_regulator(random.choice(moved), ylens=length, f0=f0)[0]
            near = model.length_regulator(own, ylens=length, f0=f0)[0]
        t = min(mel.size(2), far.size(1), FRAMES)
        s = random.randint(0, min(mel.size(2), far.size(1)) - t)
        given = 0 if random.random() < 0.1 else int(random.random() * (t - 1) * 0.7)     # the part the model gets as an example
        cond = torch.cat([near[:, s:s + given], far[:, s + given:s + t]], 1)
        loss, _ = model.cfm(mel[:, :, s:s + t], torch.LongTensor([t]).to(dev), torch.LongTensor([given]).to(dev), cond, style.clone())
        opt.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(params, 1.0)
        for g in opt.param_groups:
            g["lr"] = RATE * min(1.0, i / 10)
        opt.step()
        losses.append(float(loss.detach()))
        if not np.isfinite(losses[-1]):
            raise RuntimeError("the training went wrong (not a number)")
        say(step=i, of=steps, loss=round(sum(losses[-20:]) / len(losses[-20:]), 3), seconds=round(time.time() - t0, 1))
        if i >= least and time.time() - t0 > limit:
            break
    tmp = out + ".tmp.npz"
    np.savez(tmp, **{f"{k}.{m}": getattr(a, m).detach().cpu().numpy().astype(np.float16) for k, a in added.items() for m in ("A", "B")})
    os.replace(tmp, out)
    say(done=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # noqa: BLE001
        traceback.print_exc(file=sys.stderr)
        say(error=f"{type(e).__name__}: {e}")
