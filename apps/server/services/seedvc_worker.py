"""Voice exchange worker (Seed-VC, GPL-3): runs in the singer's Python environment and keeps the models loaded.

argv: <Seed-VC code dir> <models dir>. Requests on stdin, one JSON per line:
  {"source": vocals.wav, "target": the voice's prompt.wav, "out": result.wav, "steps": 25, "auto_f0": bool, "shift": semitones,
   "trained": trained.npz or null}
Answers on stdout: {"ready": true} once, then {"step": i, "of": n} for every diffusion step, then {"done": true, "file": ...} or
{"error": ...} per request.

Seed-VC's own inference script is used as it is; only where it finds its files is changed: the models are plain files in
the models dir (no Hugging Face cache, whose symbolic links Windows refuses without admin rights).
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import shutil
import sys
import tempfile
import traceback
import types


def say(**kw) -> None:
    print(json.dumps(kw), flush=True)


def main() -> None:
    repo, models = sys.argv[1], sys.argv[2]
    here = os.path.dirname(os.path.abspath(__file__))
    try:
        sys.path.insert(0, repo)
        os.chdir(repo)
        # the descript-audio-codec quantizer is only used by models without pitch input: a stand-in, so that the
        # package (and its many dependencies) is not needed
        dac = types.ModuleType("dac"); nn = types.ModuleType("dac.nn"); q = types.ModuleType("dac.nn.quantize")
        q.VectorQuantize = object
        sys.modules.update({"dac": dac, "dac.nn": nn, "dac.nn.quantize": q})
        import torch
        import yaml
        from transformers import WhisperModel
        cuda = torch.cuda.is_available()
        if not cuda:                                      # the script loads whisper in float16, which the CPU cannot run
            orig = WhisperModel.from_pretrained.__func__

            def fp32(cls, *a, **k):
                k["torch_dtype"] = torch.float32
                return orig(cls, *a, **k)
            WhisperModel.from_pretrained = classmethod(fp32)
        # Apple's graphics cannot compute the complex numbers of the pitch detection in this PyTorch
        # ("Trying to convert ComplexFloat to the MPS backend", issue #481): a Mac uses the processor
        torch.backends.mps.is_available = lambda: False
        import inference as inf
        import modules.flow_matching as fm

        def counted(items):                                # every diffusion step is reported: the app shows a real progress
            items = list(items)
            for i, x in enumerate(items, 1):
                say(step=i, of=len(items))
                yield x
        fm.tqdm = counted

        files = {
            ("lj1995/VoiceConversionWebUI", "rmvpe.pt"): os.path.join(models, "rmvpe", "rmvpe.pt"),
            ("funasr/campplus", "campplus_cn_common.bin"): os.path.join(models, "campplus", "campplus_cn_common.bin"),
        }

        def local(repo_id, model_filename="pytorch_model.bin", config_filename=None):
            p = files[(repo_id, model_filename)]
            return p if config_filename is None else (p, None)
        inf.load_custom_model_from_hf = local

        dit = os.path.join(models, "dit", "DiT_seed_v2_uvit_whisper_base_f0_44k_bigvgan_pruned_ft_ema_v2.pth")
        cfg = yaml.safe_load(open(os.path.join(models, "dit", "config_dit_mel_seed_uvit_whisper_base_f0_44k.yml"), encoding="utf-8"))
        cfg["model_params"]["vocoder"]["name"] = os.path.join(models, "bigvgan")
        cfg["model_params"]["speech_tokenizer"]["name"] = os.path.join(models, "whisper-small")
        cfg_path = os.path.join(models, "dit", "config-local.yml")
        with open(cfg_path, "w", encoding="utf-8") as f:
            yaml.safe_dump(cfg, f)
        base = dict(f0_condition=True, checkpoint=dit, config=cfg_path, fp16=cuda, length_adjust=1.0,
                    inference_cfg_rate=0.7, semi_tone_shift=0)
        loaded = list(inf.load_models(argparse.Namespace(**base)))
        model_est, card_est = loaded[0].cfm.estimator, None
        if not cuda:                                        # a graphics card of AMD or Intel: only where it is right and quicker
            try:
                import importlib.util
                spec = importlib.util.spec_from_file_location("seedvc_gpu", os.path.join(here, "seedvc_gpu.py"))
                gpu = importlib.util.module_from_spec(spec); spec.loader.exec_module(gpu)

                def note(t):
                    print(f"[voice exchange] {t}", file=sys.stderr, flush=True)
                    say(note=t)
                cfm = loaded[0].cfm
                est, loaded[3] = gpu.switch_on(cfm.estimator, loaded[3], os.path.join(models, "onnx"), note,
                                               always=os.environ.get("AMS_SEEDVC_ORT") == "CPU")
                if est is not cfm.estimator:
                    del cfm._modules["estimator"]           # a plain object in the place of the PyTorch model
                    cfm.__dict__["estimator"] = card_est = est
            except Exception as e:  # noqa: BLE001 - the processor does it, as before
                print(f"[voice exchange] the graphics card is not used: {type(e).__name__}: {e}", file=sys.stderr, flush=True)
        inf.load_models = lambda _args: loaded              # main() loads the models each time: keep them
    except Exception as e:  # noqa: BLE001
        traceback.print_exc(file=sys.stderr)
        say(error=f"The voice exchange could not start: {type(e).__name__}: {e}")
        return
    weights, worn = {}, [None]                               # the model's own weights of the trained layers, and whose training is in

    def wear(path) -> None:
        """the training of a voice (services/voicetrain.py) is added to the model, or taken out again (None)"""
        key = (path, os.path.getmtime(path)) if path else None
        if key == worn[0]:
            return
        import numpy as np
        est = model_est
        if card_est is not None:                            # the copy for the graphics card has fixed weights: a trained voice
            cfm = loaded[0].cfm                             # is computed by the PyTorch model
            cfm._modules.pop("estimator", None)
            cfm.__dict__.pop("estimator", None)
            if path:
                cfm._modules["estimator"] = model_est
            else:
                cfm.__dict__["estimator"] = card_est
        with torch.no_grad():
            for n, w in weights.items():
                est.get_submodule(n).weight.copy_(w)
            worn[0] = None
            if path:
                with np.load(path, allow_pickle=False) as z:
                    for n in {k[:-2] for k in z.files}:
                        w = est.get_submodule(n).weight
                        weights.setdefault(n, w.detach().clone())
                        a, b = (torch.from_numpy(z[f"{n}.{m}"].astype(np.float32)).to(w.device) for m in ("A", "B"))
                        w.add_((b @ a).to(w.dtype))
        worn[0] = key

    say(ready=True)
    for line in sys.stdin:
        try:
            req = json.loads(line)
            wear(req.get("trained"))
            with tempfile.TemporaryDirectory() as tmp:
                inf.main(argparse.Namespace(**{**base, "semi_tone_shift": int(req.get("shift", 0))}, source=req["source"], target=req["target"], output=tmp,
                                            diffusion_steps=int(req.get("steps", 25)), auto_f0_adjust=bool(req.get("auto_f0"))))
                made = glob.glob(os.path.join(tmp, "*.wav"))
                if not made:
                    raise RuntimeError("Seed-VC wrote no file")
                shutil.move(made[0], req["out"])
            say(done=True, file=req["out"])
        except Exception as e:  # noqa: BLE001
            traceback.print_exc(file=sys.stderr)
            say(error=f"{type(e).__name__}: {e}")


if __name__ == "__main__":
    main()
