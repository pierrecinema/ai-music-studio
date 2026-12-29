"""ACE-Step 1.5 through acestep.cpp (services/acecpp.py).

The real program is a C++ binary with multi-GB models and cannot run in a test, so a small stand-in speaks its HTTP
protocol (as written in acestep.cpp's docs/ARCHITECTURE.md): /health, /props, POST /lm and /synth that return a job id,
GET /job?id=N (status) and GET /job?id=N&result=1. What this pins: the files that are picked, the request that is built,
the multipart answer that is unpacked, and the whole chain start -> plan -> synth -> wav file -> stop.
"""

import json
import os
import stat
import sys
import textwrap

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from services import acecpp  # noqa: E402

FAKE = textwrap.dedent('''\
    #!{python}
    import json, os, sys
    from http.server import BaseHTTPRequestHandler, HTTPServer
    from urllib.parse import urlparse, parse_qs
    args = sys.argv[1:]
    port = int(args[args.index("--port") + 1])
    seen = []
    jobs = {{}}
    if os.environ.get("FAKE_FP16_OFF") and not ("--device" in args and args[args.index("--device") + 1] == "CPU"):
        print("ggml_vulkan: 0 = AMD Radeon R9 200 Series (AMD proprietary driver) | uma: 0 | fp16: 0 | bf16: 0 | warp size: 64", flush=True)
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def _send(self, code, ctype, body):
            self.send_response(code); self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
        def do_GET(self):
            u = urlparse(self.path); q = parse_qs(u.query)
            if u.path == "/health": return self._send(200, "application/json", b'{{"status":"ok"}}')
            if u.path == "/props":
                return self._send(200, "application/json", json.dumps({{"models": {{
                    "lm": ["acestep-5Hz-lm-0.6B-Q8_0.gguf"], "embedding": ["Qwen3-Embedding-0.6B-Q8_0.gguf"],
                    "dit": ["acestep-v15-xl-turbo-Q4_K_M.gguf"], "vae": ["vae-BF16.gguf"]}}}}).encode())
            if u.path == "/job":
                j = jobs[q["id"][0]]
                if "result" in q: return self._send(200, j["ctype"], j["body"])
                return self._send(200, "application/json", b'{{"status":"done"}}')
            self._send(404, "application/json", b'{{"error":"no"}}')
        def do_POST(self):
            n = int(self.headers.get("Content-Length", 0)); body = json.loads(self.rfile.read(n) or b"{{}}")
            u = urlparse(self.path)
            jid = str(len(jobs) + 1)
            if os.environ.get("FAKE_LOG"):
                open(os.environ["FAKE_LOG"], "a").write(json.dumps([u.path, body, args, os.environ.get("GGML_VK_MAX_NODES_PER_SUBMIT", "")]) + "\\n")
            if u.path == "/lm":
                seen.append(("lm", body))
                item = dict(body, lyrics=body.get("lyrics") or "[Verse] la la", duration=body["duration"], audio_codes=",".join(str(n) for n in range(int(body["duration"] * 5))), bpm=120, caption="PLANNED " + body["caption"])
                cpu = "--device" in args and args[args.index("--device") + 1] == "CPU"
                if os.environ.get("FAKE_LM_FA") and "--no-fa" not in args and not cpu:
                    item = dict(body, caption="gibberish", audio_codes="")
                crash = os.environ.get("FAKE_LM_CRASH")
                if crash and not cpu and (crash != "fa" or "--no-fa" not in sys.argv):
                    print("[Store] Load LM: 816 ms" if crash != "memory" else "ErrorOutOfDeviceMemory", flush=True)
                    os._exit(1)
                if os.environ.get("FAKE_LM_SHORT") and not cpu:
                    item = dict(item, audio_codes=",".join(str(n) for n in range(21)))
                if os.environ.get("FAKE_LM_EMPTY") == "always" or (os.environ.get("FAKE_LM_EMPTY") and not cpu):
                    item = dict(body, caption="gibberish", audio_codes="")
                jobs[jid] = {{"ctype": "application/json", "body": json.dumps([item]).encode()}}
            elif u.path == "/synth":
                seen.append(("synth", body))
                flag = os.environ.get("FAKE_CRASH_FILE")
                if flag and os.path.exists(flag):
                    left = open(flag).read()
                    if len(left) > 1:
                        open(flag, "w").write(left[1:])
                    else:
                        os.remove(flag)
                    print("[DiT] Solver: ODE Euler (1 NFE/step, order 1)", flush=True)
                    print(os.environ.get("FAKE_CRASH_TEXT", "ggml_vulkan: device lost on Vulkan0"), flush=True)
                    os._exit(1)
                b = b"BOUNDARY"
                wav = b"RIFF....WAVEfake-audio-" + str(body.get("seed")).encode()
                mixed = (b"--" + b + b"\\r\\nContent-Type: audio/wav\\r\\nContent-Length: " + str(len(wav)).encode() + b"\\r\\n\\r\\n" + wav +
                         b"\\r\\n--" + b + b"\\r\\nContent-Type: application/octet-stream\\r\\n\\r\\n" + b"\\x00" * 16 + b"\\r\\n--" + b + b"--\\r\\n")
                jobs[jid] = {{"ctype": "multipart/mixed; boundary=BOUNDARY", "body": mixed}}
            else:
                return self._send(404, "application/json", b'{{"error":"no"}}')
            self._send(200, "application/json", json.dumps({{"id": jid}}).encode())
    HTTPServer(("127.0.0.1", port), H).serve_forever()
''')


def make_install(tmp_path, dit="acestep-v15-xl-turbo-Q4_K_M.gguf", lm="acestep-5Hz-lm-0.6B-Q8_0.gguf"):
    d = tmp_path / "bin"
    m = tmp_path / "models"
    d.mkdir()
    m.mkdir()
    exe = d / "ace-server"
    exe.write_text(FAKE.format(python=sys.executable))
    exe.chmod(exe.stat().st_mode | stat.S_IEXEC)
    for n in (dit, lm, "Qwen3-Embedding-0.6B-Q8_0.gguf", "vae-BF16.gguf"):
        (m / n).write_bytes(b"x")
    return d, m


def test_file_picking():
    names = ["acestep-v15-turbo-Q8_0.gguf", "acestep-v15-turbo-Q4_K_M.gguf", "acestep-v15-xl-turbo-Q4_K_M.gguf",
             "acestep-v15-turbo-shift3-Q4_K_M.gguf", "acestep-5Hz-lm-0.6B-Q8_0.gguf", "acestep-5Hz-lm-4B-Q8_0.gguf",
             "acestep-5Hz-lm-1.7B-Q8_0.gguf", "Qwen3-Embedding-0.6B-Q8_0.gguf", "vae-BF16.gguf"]
    assert acecpp.pick_dit(names, "ace-step-cpp") == "acestep-v15-turbo-Q4_K_M.gguf"      # smallest first, not shift3
    assert acecpp.pick_dit(names, "ace-step-cpp-xl") == "acestep-v15-xl-turbo-Q4_K_M.gguf"
    assert acecpp.pick_lm(names) == "acestep-5Hz-lm-0.6B-Q8_0.gguf"          # the small one first
    assert acecpp.pick_lm(["acestep-5Hz-lm-4B-Q8_0.gguf", "acestep-5Hz-lm-1.7B-Q8_0.gguf"]) == "acestep-5Hz-lm-1.7B-Q8_0.gguf"
    assert acecpp.pick_dit(["acestep-v15-turbo-Q8_0.gguf"], "ace-step-cpp-xl") is None
    assert acecpp.pick_embedding(names).startswith("Qwen3")
    assert acecpp.pick_vae(names) == "vae-BF16.gguf"


def test_installed_and_missing(tmp_path, monkeypatch):
    d, m = make_install(tmp_path)
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    assert acecpp.installed("ace-step-cpp-xl")
    assert not acecpp.installed("ace-step-cpp")           # only the XL file is there
    assert acecpp.missing_models("ace-step-cpp") == ["ACE-Step 1.5 Turbo"]
    assert "Turbo" in acecpp.not_installed_text("ace-step-cpp")
    monkeypatch.setenv("AMS_ACECPP_DIR", str(tmp_path / "nowhere"))
    assert not acecpp.installed()
    assert "not installed" in acecpp.not_installed_text("ace-step-cpp-xl")


def test_build_request():
    r = acecpp.build_request({"caption": "dark techno", "lyrics": "", "instrumental": True, "seconds": 75, "seed": 7,
                              "bpm": 132, "key": "A minor", "time_signature": "4", "language": "German"},
                             lm_model="lm.gguf", synth_model="dit.gguf")
    assert r["lyrics"] == "[Instrumental]" and r["duration"] == 75.0 and r["seed"] == 7 and r["lm_seed"] == 7
    assert r["vocal_language"] == "de" and r["bpm"] == 132 and r["keyscale"] == "A minor" and r["timesignature"] == "4"
    assert r["peak_clip"] == 0                                      # no cut peaks (issue #478)
    assert r["output_format"] == "wav16" and r["lm_model"] == "lm.gguf" and r["synth_model"] == "dit.gguf"
    assert "adapter" not in r
    assert r["use_cot_caption"] is False                      # the style text is kept as typed
    t = acecpp.build_request({"caption": "techno, acid, 132 bpm, instrumental", "seconds": 60})
    assert t["bpm"] == 132 and acecpp.build_request({"caption": "techno 999 bpm", "seconds": 60}).get("bpm") is None
    assert acecpp.build_request({"caption": "techno 132 bpm", "bpm": 140, "seconds": 60})["bpm"] == 140      # the field wins
    s = acecpp.build_request({"caption": "x", "lyrics": "la la", "seconds": 30}, adapter="my-lora", adapter_scale=0.7)
    assert s["lyrics"] == "la la" and s["adapter"] == "my-lora" and s["adapter_scale"] == 0.7 and s["seed"] == -1 and s["lm_seed"] == -1
    assert "vocal_language" not in s
    assert "inference_steps" not in acecpp.build_request({"caption": "x", "seconds": 30, "steps": 8})   # 8 = what the Turbo models do
    assert acecpp.build_request({"caption": "x", "seconds": 30, "steps": 32})["inference_steps"] == 32
    assert acecpp.build_request({"caption": "x", "seconds": 30, "steps": 100})["inference_steps"] == 100


def test_audio_from_multipart():
    body = (b"--B\r\nContent-Type: audio/wav\r\n\r\nWAVDATA\r\n--B\r\nContent-Type: application/octet-stream\r\n\r\nLAT\r\n--B--\r\n")
    assert acecpp.audio_from_multipart("multipart/mixed; boundary=B", body) == b"WAVDATA"
    assert acecpp.audio_from_multipart("audio/wav", b"RAW") == b"RAW"
    with pytest.raises(RuntimeError):
        acecpp.audio_from_multipart("application/json", b"{}")


def calls(path):
    return [json.loads(l) for l in path.read_text().splitlines()] if path.exists() else []


def test_generate_end_to_end(tmp_path, monkeypatch):
    d, m = make_install(tmp_path)
    monkeypatch.setenv("AMS_ACECPP_LM", "1")
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    stages, done, procs = [], [], []
    out1, out2 = tmp_path / "a.wav", tmp_path / "b.wav"
    secs = acecpp.generate(
        {"caption": "pop", "lyrics": "", "instrumental": False, "seconds": 40, "seed": 11, "language": "English"},
        str(out1), more=[{"seed": 12, "out": str(out2)}], engine="ace-step-cpp-xl",
        on_stage=lambda s, t: stages.append((s, t)), on_done=lambda i, s: done.append(i),
        on_proc=procs.append, log=lambda *_: None)
    assert secs == 40.0 and done == [0, 1]
    assert out1.read_bytes().endswith(b"fake-audio-11") and out2.read_bytes().endswith(b"fake-audio-12")
    assert any("planning" in t for _, t in stages) and any("making the music" in t for _, t in stages)
    assert procs and procs[0].poll() is not None          # the server was stopped after the job


def test_the_card_is_free_while_the_voice_is_changed(tmp_path, monkeypatch):
    d, m = make_install(tmp_path)
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    procs, free = [], []
    outs = [tmp_path / "a.wav", tmp_path / "b.wav"]
    acecpp.generate({"caption": "pop", "seconds": 40, "seed": 11}, str(outs[0]), more=[{"seed": 12, "out": str(outs[1])}],
                    engine="ace-step-cpp-xl", on_proc=procs.append, log=lambda *_: None, free_card=True,
                    on_done=lambda i, s: free.append(all(p.poll() is not None for p in procs)))
    assert free == [True, True]                           # no engine program runs in on_done
    assert outs[1].read_bytes().endswith(b"fake-audio-12")


def test_generate_stops_when_cancelled(tmp_path, monkeypatch):
    d, m = make_install(tmp_path)
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    with pytest.raises(RuntimeError, match="Stopped"):
        acecpp.generate({"caption": "x", "seconds": 30, "seed": 1}, str(tmp_path / "c.wav"), engine="ace-step-cpp-xl",
                        log=lambda *_: None, cancelled=lambda: True)


def test_generate_without_the_program(tmp_path, monkeypatch):
    monkeypatch.setenv("AMS_ACECPP_DIR", str(tmp_path))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(tmp_path))
    with pytest.raises(RuntimeError, match="not installed"):
        acecpp.generate({"caption": "x", "seconds": 30}, str(tmp_path / "d.wav"), engine="ace-step-cpp")


def test_a_lost_graphics_card_restarts_the_engine_and_the_take_is_tried_again(tmp_path, monkeypatch):
    d, m = make_install(tmp_path)
    flag = tmp_path / "crash-once"
    flag.write_text("x")
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    monkeypatch.setenv("FAKE_CRASH_FILE", str(flag))
    monkeypatch.setenv("FAKE_LOG", str(tmp_path / "calls_lost.jsonl"))
    warnings, done = [], []
    out = tmp_path / "e.wav"
    secs = acecpp.generate({"caption": "techno", "instrumental": True, "seconds": 30, "seed": 5}, str(out),
                           engine="ace-step-cpp-xl", log=lambda *_: None, on_warning=warnings.append,
                           on_done=lambda i, s: done.append(i))
    assert secs == 30.0 and done == [0] and out.read_bytes().endswith(b"fake-audio-5")
    assert not flag.exists() and any("graphics card failed" in w for w in warnings)
    # the plan of the song took minutes and is still good: it is not made again
    assert [c[0] for c in calls(tmp_path / "calls_lost.jsonl")].count("/lm") == 1


def test_other_failures_are_not_retried(tmp_path, monkeypatch):
    d, m = make_install(tmp_path)
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    monkeypatch.setattr(acecpp.Server, "job", lambda self, *a, **k: (_ for _ in ()).throw(RuntimeError("Engine error 400: bad request")))
    with pytest.raises(RuntimeError, match="400"):
        acecpp.generate({"caption": "x", "seconds": 30, "seed": 1}, str(tmp_path / "f.wav"), engine="ace-step-cpp-xl", log=lambda *_: None)


def test_without_the_planning_step_only_the_music_model_runs(tmp_path, monkeypatch):
    d, m = make_install(tmp_path)
    log = tmp_path / "calls.jsonl"
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    monkeypatch.setenv("FAKE_LOG", str(log))
    monkeypatch.setenv("AMS_ACECPP_LM", "0")
    out = tmp_path / "g.wav"
    acecpp.generate({"caption": "techno rave, acid", "instrumental": True, "seconds": 60, "seed": 3}, str(out),
                    engine="ace-step-cpp-xl", log=lambda *_: None)
    made = calls(log)
    assert [c[0] for c in made] == ["/synth"]                      # no /lm call: that step wrote nonsense on an old Radeon
    body = made[0][1]
    assert body["caption"] == "techno rave, acid" and body["lyrics"] == "[Instrumental]" and body["duration"] == 60.0
    assert body["synth_model"] == "acestep-v15-xl-turbo-Q4_K_M.gguf" and "lm_model" not in body and "audio_codes" not in body
    assert out.read_bytes().endswith(b"fake-audio-3")


def test_the_planning_step_runs_by_default_with_the_small_language_model(tmp_path, monkeypatch):
    d, m = make_install(tmp_path)
    log = tmp_path / "calls4.jsonl"
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    monkeypatch.setenv("FAKE_LOG", str(log))
    monkeypatch.delenv("AMS_ACECPP_LM", raising=False)
    acecpp.generate({"caption": "techno", "seconds": 30, "seed": 2}, str(tmp_path / "l.wav"), engine="ace-step-cpp-xl", log=lambda *_: None)
    assert [c[0] for c in calls(log)] == ["/lm", "/synth"]
    assert calls(log)[0][1]["lm_model"] == "acestep-5Hz-lm-0.6B-Q8_0.gguf"
    assert calls(log)[1][1]["caption"] == "PLANNED techno" and acecpp.count_codes(calls(log)[1][1]["audio_codes"]) == 150


def test_with_only_a_bigger_language_model_the_step_is_skipped_with_a_note(tmp_path, monkeypatch):
    d, m = make_install(tmp_path, lm="acestep-5Hz-lm-1.7B-Q8_0.gguf")
    log = tmp_path / "calls5.jsonl"
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    monkeypatch.setenv("FAKE_LOG", str(log))
    monkeypatch.delenv("AMS_ACECPP_LM", raising=False)
    warnings = []
    acecpp.generate({"caption": "techno", "seconds": 30, "seed": 2}, str(tmp_path / "m.wav"), engine="ace-step-cpp-xl",
                    log=lambda *_: None, on_warning=warnings.append)
    assert [c[0] for c in calls(log)] == ["/synth"] and any("0.6B" in w for w in warnings)


def test_a_planning_step_without_codes_falls_back_to_the_typed_prompt(tmp_path, monkeypatch):
    d, m = make_install(tmp_path)
    log = tmp_path / "calls2.jsonl"
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    monkeypatch.delenv("AMS_ACECPP_LM", raising=False)
    monkeypatch.setenv("FAKE_LM_EMPTY", "always")
    monkeypatch.setenv("FAKE_LOG", str(log))
    warnings = []
    acecpp.generate({"caption": "techno", "seconds": 30, "seed": 4}, str(tmp_path / "h.wav"), engine="ace-step-cpp-xl",
                    log=lambda *_: None, on_warning=warnings.append)
    made = calls(log)
    assert [c[0] for c in made] == ["/lm", "/lm", "/lm", "/synth"]   # card, card without flash attention, processor, then the typed prompt
    assert made[1][1]["caption"] == "techno"                       # not the gibberish of the planning step
    assert any("planning step" in w for w in warnings)


def test_vae_tile_size_follows_the_graphics_memory():
    assert acecpp.vae_chunk_for(4) == 256 and acecpp.vae_chunk_for(6) == 384 and acecpp.vae_chunk_for(8) == 512
    assert acecpp.vae_chunk_for(16) == 1024 and acecpp.vae_chunk_for(0) == 512


def test_the_server_gets_the_tile_size_and_a_memory_error_makes_it_smaller(tmp_path, monkeypatch):
    d, m = make_install(tmp_path)
    flag = tmp_path / "crash-once2"
    flag.write_text("x")
    log = tmp_path / "calls3.jsonl"
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    monkeypatch.setenv("AMS_ACECPP_VAE_CHUNK", "256")
    monkeypatch.setenv("FAKE_CRASH_FILE", str(flag))
    monkeypatch.setenv("FAKE_CRASH_TEXT", "ggml_vulkan: vk::Device::allocateMemory: ErrorOutOfDeviceMemory")
    seen_args: list[list[str]] = []
    real = acecpp.Server.start

    def spy(self, *a, **k):
        seen_args.append(list(self.extra))
        return real(self, *a, **k)
    monkeypatch.setattr(acecpp.Server, "start", spy)
    warnings = []
    acecpp.generate({"caption": "x", "seconds": 30, "seed": 6}, str(tmp_path / "i.wav"), engine="ace-step-cpp-xl",
                    log=lambda *_: None, on_warning=warnings.append)
    assert seen_args[0][:2] == ["--vae-chunk", "256"] and seen_args[1][:2] == ["--vae-chunk", "128"]
    assert any("smaller tiles" in w for w in warnings)


def test_an_out_of_memory_failure_is_explained_in_plain_words(tmp_path, monkeypatch):
    d, m = make_install(tmp_path)
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    monkeypatch.setattr(acecpp, "TRIES_PER_TAKE", 1)
    monkeypatch.setattr(acecpp.Server, "job", lambda self, *a, **k: (_ for _ in ()).throw(RuntimeError("The engine answer had no audio part.")))
    monkeypatch.setattr(acecpp.Server, "tail", lambda self, n=6: "ggml_vulkan: vk::Device::allocateMemory: ErrorOutOfDeviceMemory")
    with pytest.raises(RuntimeError, match="ran out of memory"):
        acecpp.generate({"caption": "x", "seconds": 30, "seed": 1}, str(tmp_path / "j.wav"), engine="ace-step-cpp-xl", log=lambda *_: None)


def test_extra_switches_are_filtered():
    assert acecpp.parse_extra_args("--no-fa") == ["--no-fa"]
    assert acecpp.parse_extra_args("  --no-fa --clamp-fp16 ") == ["--no-fa", "--clamp-fp16"]
    assert acecpp.parse_extra_args("--device Vulkan0 --no-fa") == ["--device", "Vulkan0", "--no-fa"]
    assert acecpp.parse_extra_args("--rm-rf --port 99 --models x --no-fa") == ["--no-fa"]     # nothing outside the list
    assert acecpp.parse_extra_args("--device ; evil") == [] and acecpp.parse_extra_args("") == []


def test_the_switches_reach_the_program(tmp_path, monkeypatch):
    d, m = make_install(tmp_path)
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    monkeypatch.setenv("AMS_ACECPP_ARGS", "--no-fa")
    seen: list[list[str]] = []
    real = subprocess_popen = acecpp.subprocess.Popen

    def spy(cmd, *a, **k):
        seen.append(list(cmd))
        return real(cmd, *a, **k)
    monkeypatch.setattr(acecpp.subprocess, "Popen", spy)
    acecpp.generate({"caption": "x", "seconds": 30, "seed": 8}, str(tmp_path / "k.wav"), engine="ace-step-cpp-xl", log=lambda *_: None)
    assert "--no-fa" in seen[0] and "--vae-chunk" in seen[0]


def test_a_planning_step_without_codes_on_the_graphics_card_is_done_on_the_processor(tmp_path, monkeypatch):
    d, m = make_install(tmp_path)
    log = tmp_path / "calls6.jsonl"
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    monkeypatch.delenv("AMS_ACECPP_LM", raising=False)
    monkeypatch.setenv("FAKE_LM_EMPTY", "1")                      # only the graphics-card server writes nonsense
    monkeypatch.setenv("FAKE_LOG", str(log))
    warnings = []
    acecpp.generate({"caption": "techno", "seconds": 30, "seed": 4}, str(tmp_path / "n.wav"), engine="ace-step-cpp-xl",
                    more=[{"seed": 5, "out": str(tmp_path / "o.wav")}], log=lambda *_: None, on_warning=warnings.append)
    made = [c[0] for c in calls(log)]
    assert made == ["/lm", "/lm", "/lm", "/synth", "/lm", "/synth"]   # the second song goes straight to the processor
    assert [c[1]["caption"] for c in calls(log) if c[0] == "/synth"] == ["PLANNED techno", "PLANNED techno"]
    assert sum("on the processor" in w for w in warnings) == 1


def test_a_lora_the_vulkan_program_cannot_merge_is_dropped(tmp_path, monkeypatch):
    d, m = make_install(tmp_path)
    flag = tmp_path / "crash-lora"
    flag.write_text("x")
    log = tmp_path / "calls7.jsonl"
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    monkeypatch.setenv("AMS_ACECPP_LM", "0")
    monkeypatch.setenv("FAKE_CRASH_FILE", str(flag))
    monkeypatch.setenv("FAKE_CRASH_TEXT", "Missing CPY op for types: q4_K f32")
    monkeypatch.setenv("FAKE_LOG", str(log))
    warnings = []
    lora = tmp_path / "loras" / "edm"
    lora.mkdir(parents=True)
    out = tmp_path / "p.wav"
    acecpp.generate({"caption": "techno", "seconds": 30, "seed": 6, "lora_path": str(lora), "lora_scale": 0.75}, str(out),
                    engine="ace-step-cpp-xl", log=lambda *_: None, on_warning=warnings.append)
    synths = [c[1] for c in calls(log) if c[0] == "/synth"]
    assert "adapter" in synths[0] and "adapter" not in synths[-1]       # the retry has no LoRA
    assert out.read_bytes().endswith(b"fake-audio-6") and any("LoRA cannot be used" in w for w in warnings)


def test_codes_must_fit_the_length():
    codes = lambda n: ",".join(str(i) for i in range(n))
    assert acecpp.count_codes(codes(21)) == 21 and acecpp.count_codes("") == 0 and acecpp.count_codes(None) == 0 and acecpp.count_codes([1, 2, 3]) == 3
    assert acecpp.codes_fit({"audio_codes": codes(325)}, 65)               # 65 s = 325 codes
    assert acecpp.codes_fit({"audio_codes": codes(260)}, 65)               # a little short is fine
    assert not acecpp.codes_fit({"audio_codes": codes(21)}, 65)             # the 4-second clip of the Radeon
    assert not acecpp.codes_fit({}, 65) and not acecpp.codes_fit({"audio_codes": ""}, 65)


def test_too_few_codes_are_treated_like_no_codes(tmp_path, monkeypatch):
    d, m = make_install(tmp_path)
    log = tmp_path / "calls8.jsonl"
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    monkeypatch.delenv("AMS_ACECPP_LM", raising=False)
    monkeypatch.setenv("FAKE_LM_SHORT", "1")                     # the graphics-card server returns 21 codes only
    monkeypatch.setenv("FAKE_LOG", str(log))
    acecpp.generate({"caption": "techno", "seconds": 65, "seed": 4}, str(tmp_path / "q.wav"), engine="ace-step-cpp-xl", log=lambda *_: None)
    made = [c[0] for c in calls(log)]
    assert made == ["/lm", "/lm", "/lm", "/synth"]                # card, card without flash attention, processor
    synth = [c[1] for c in calls(log) if c[0] == "/synth"][0]
    assert acecpp.count_codes(synth["audio_codes"]) >= 0.75 * 325   # the processor's plan has the full length


def test_flash_attention_is_switched_off_for_a_card_that_calculates_it_wrongly_and_remembered(tmp_path, monkeypatch):
    d, m = make_install(tmp_path)
    log = tmp_path / "calls9.jsonl"
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    monkeypatch.delenv("AMS_ACECPP_LM", raising=False)
    monkeypatch.setenv("FAKE_LM_FA", "1")                         # nonsense with flash attention, fine without
    monkeypatch.setenv("FAKE_LOG", str(log))
    seen: list[list[str]] = []
    real = acecpp.subprocess.Popen

    def spy(cmd, *a, **k):
        seen.append(list(cmd))
        return real(cmd, *a, **k)
    monkeypatch.setattr(acecpp.subprocess, "Popen", spy)
    warnings = []
    assert not acecpp.no_fa_enabled()
    acecpp.generate({"caption": "techno", "seconds": 30, "seed": 4}, str(tmp_path / "r.wav"), engine="ace-step-cpp-xl",
                    log=lambda *_: None, on_warning=warnings.append)
    assert [c[0] for c in calls(log)] == ["/lm", "/lm", "/synth"]         # no processor needed: the card works without it
    assert "--no-fa" not in seen[0] and "--no-fa" in seen[1] and "--no-fa" in seen[-1]
    assert acecpp.no_fa_enabled() and any("flash attention" in w for w in warnings)
    # the next song (a new start of the app) begins with flash attention off: one planning call, no detour
    log.unlink()
    seen.clear()
    acecpp.generate({"caption": "techno", "seconds": 30, "seed": 5}, str(tmp_path / "s.wav"), engine="ace-step-cpp-xl", log=lambda *_: None)
    assert [c[0] for c in calls(log)] == ["/lm", "/synth"] and "--no-fa" in seen[0]


def test_a_card_without_fast_16_bit_maths_plans_on_the_processor_from_the_start(tmp_path, monkeypatch):
    d, m = make_install(tmp_path)
    log = tmp_path / "calls_fp16.jsonl"
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    monkeypatch.delenv("AMS_ACECPP_LM", raising=False)
    monkeypatch.setenv("FAKE_FP16_OFF", "1")                       # the card writes plausible but wrong planning results
    monkeypatch.setenv("FAKE_LOG", str(log))
    warnings = []
    acecpp.generate({"caption": "techno", "seconds": 30, "seed": 4}, str(tmp_path / "p.wav"), engine="ace-step-cpp-xl",
                    log=lambda *_: None, on_warning=warnings.append)
    assert [c[0] for c in calls(log)] == ["/lm", "/synth"]         # the one /lm call came from the processor server
    assert calls(log)[0][2][-2:] == ["--device", "CPU"]
    assert not any("flash" in w for w in warnings)


def test_the_planning_step_can_be_switched_off_in_create(tmp_path, monkeypatch):
    d, m = make_install(tmp_path)
    log = tmp_path / "calls_noplan.jsonl"
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    monkeypatch.delenv("AMS_ACECPP_LM", raising=False)
    monkeypatch.setenv("FAKE_LOG", str(log))
    warnings = []
    acecpp.generate({"caption": "techno", "seconds": 30, "seed": 4, "plan": False}, str(tmp_path / "q.wav"),
                    engine="ace-step-cpp-xl", log=lambda *_: None, on_warning=warnings.append)
    assert [c[0] for c in calls(log)] == ["/synth"] and not warnings


def test_step_lines_of_the_music_model_give_a_progress_bar():
    """#311: "[DiT] Step 3/8" lines of the engine are read, so the page shows a percentage and the time left."""
    from types import SimpleNamespace

    s = acecpp.Server("models", exe="ace-server")
    s.proc = SimpleNamespace(stdout=[b"[DiT] Batch N=1\n", b"[DiT] Step 1/8 t=1.000\n", b"[DiT] Step 3/8 t=0.900\n"])
    s._read()
    assert s.dit == (3, 8)
    s.proc = SimpleNamespace(stdout=[b"[VAE] Tiled decode: 42 tiles\n"])
    s._read()
    assert s.dit is None      # decoding to audio has no step count


@pytest.mark.parametrize("ext,sr,channels", [("flac", 44100, 2), ("flac", 96000, 2), ("ogg", 48000, 1), ("wav", 44100, 2), ("aiff", 44100, 2)])
def test_the_song_to_remix_is_sent_as_wav(tmp_path, ext, sr, channels):
    import io
    import numpy as np
    import soundfile as sf
    p = tmp_path / f"song.{ext}"
    t = np.arange(sr) / sr
    sf.write(str(p), np.stack([0.3 * np.sin(2 * np.pi * 440 * t)] * channels, 1), sr)
    raw = acecpp.source_wav(str(p))
    info = sf.info(io.BytesIO(raw))
    assert raw[:4] == b"RIFF" and info.subtype == "PCM_16" and info.samplerate == min(sr, 48000) and info.channels == channels
    assert abs(info.duration - 1) < 0.01


def test_a_song_that_cannot_be_read_is_named(tmp_path, monkeypatch):
    from services import audio_save
    monkeypatch.setattr(audio_save, "_decode_with_ffmpeg", lambda p: None)
    p = tmp_path / "broken.flac"
    p.write_bytes(b"no audio")
    with pytest.raises(RuntimeError, match="broken.flac"):
        acecpp.source_wav(str(p))


def remix(tmp_path, monkeypatch, seconds, vram, fail=0, engine="ace-step-cpp-xl", turbo=True, sizes=(2851, 1379)):
    """makes a remix with a stand-in for the engine that fails `fail` times; returns [(model, on the processor), ...] and the warnings"""
    import numpy as np
    import soundfile as sf
    d, m = make_install(tmp_path)
    for n, mb in zip(("acestep-v15-xl-turbo-Q4_K_M.gguf", "acestep-v15-turbo-Q4_K_M.gguf"), sizes):
        if turbo or "xl" in n:
            with open(m / n, "wb") as f:
                f.truncate(mb * 1048576)                                      # a sparse file: only its size counts
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    monkeypatch.setattr(acecpp, "gpu_vram_gb", lambda: vram)
    monkeypatch.setattr(acecpp.time, "sleep", lambda s: None)
    made, warnings = [], []

    class Engine:
        fp16, dit, proc = True, None, None

        def __init__(self, folder, adapters, log=None, extra=(), env=None):
            self.cpu = "--device" in extra

        def start(self):
            return None

        def stop(self):
            pass

        def tail(self):
            return "ErrorOutOfDeviceMemory"

        def get_json(self, path):
            return {}

        def job(self, path, body, files=None, **k):
            made.append((body["synth_model"], self.cpu))
            assert files["audio"][:4] == b"RIFF"
            if len(made) <= fail:
                raise RuntimeError("The engine stopped.")
            return "audio/wav", b"done"
    monkeypatch.setattr(acecpp, "Server", Engine)
    src = tmp_path / "song.flac"
    sf.write(str(src), np.zeros((4410, 2)), 44100)
    acecpp.generate({"caption": "house", "seconds": seconds, "source_seconds": seconds, "seed": 1, "source_audio": str(src)},
                    str(tmp_path / "r.wav"), engine=engine, log=lambda *_: None, on_warning=warnings.append)
    return [("XL" if "-xl-" in a else "Turbo", "CPU" if b else "GPU") for a, b in made], warnings


@pytest.mark.parametrize("seconds,vram,engine,want", [(100, 4, "ace-step-cpp-xl", ("XL", "GPU")), (300, 4, "ace-step-cpp-xl", ("XL", "GPU")), (420, 4, "ace-step-cpp-xl", ("Turbo", "GPU")),
                                                      (600, 4, "ace-step-cpp", ("Turbo", "GPU")), (600, 8, "ace-step-cpp-xl", ("XL", "GPU")),
                                                      (600, 2, "ace-step-cpp-xl", ("Turbo", "CPU")), (600, 0, "ace-step-cpp-xl", ("XL", "GPU"))])
def test_a_remix_stays_on_the_graphics_card_when_it_fits(tmp_path, monkeypatch, seconds, vram, engine, want):
    made, warnings = remix(tmp_path, monkeypatch, seconds, vram, engine=engine)
    assert made == [want]
    assert bool(warnings) == (want != (("XL" if "xl" in engine else "Turbo"), "GPU"))


def test_a_remix_that_fails_on_the_card_goes_on_with_the_smaller_model_and_then_the_processor(tmp_path, monkeypatch):
    made, warnings = remix(tmp_path, monkeypatch, 100, 4, fail=3)
    assert made == [("XL", "GPU"), ("XL", "GPU"), ("Turbo", "GPU"), ("Turbo", "CPU")]
    assert any("smaller Turbo model" in w for w in warnings) and any("processor" in w for w in warnings)


def test_a_remix_without_the_small_model_goes_to_the_processor(tmp_path, monkeypatch):
    made, _ = remix(tmp_path, monkeypatch, 420, 4, turbo=False)
    assert made == [("XL", "CPU")]


@pytest.mark.parametrize("crash, wanted", [("fa", ["/lm", "/lm", "/synth"]), ("always", ["/lm", "/lm", "/lm", "/synth"]), ("memory", ["/lm", "/lm", "/synth"])])
def test_a_program_that_crashes_while_planning_goes_on_the_safer_way(tmp_path, monkeypatch, crash, wanted):
    """Issue #471: without flash attention, then the processor; when the card is full the processor at once."""
    d, m = make_install(tmp_path)
    log = tmp_path / "calls_crash.jsonl"
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    monkeypatch.delenv("AMS_ACECPP_LM", raising=False)
    monkeypatch.setenv("FAKE_LM_CRASH", crash)
    monkeypatch.setenv("FAKE_LOG", str(log))
    warnings = []
    out = tmp_path / "crash.wav"
    acecpp.generate({"caption": "techno", "seconds": 30, "seed": 4}, str(out), engine="ace-step-cpp-xl",
                    log=lambda *_: None, on_warning=warnings.append)
    made = calls(log)
    assert [c[0] for c in made] == wanted
    assert made[-1][1]["caption"] == "PLANNED techno" and out.read_bytes().endswith(b"fake-audio-4")
    assert acecpp.no_fa_enabled() == (crash == "fa")               # kept only when it helped
    assert any("crashed" in w for w in warnings) == (crash != "memory")
    assert not any("song is tried again" in w for w in warnings)


@pytest.mark.parametrize("turbo", [True, False])
def test_a_song_too_long_for_the_card_is_not_tried_again_the_same_way(tmp_path, monkeypatch, turbo):
    """The owner's 180 seconds with XL on 4 GB: the same try again and again, with a new plan (minutes) each time."""
    d, m = make_install(tmp_path)
    if turbo:
        (m / "acestep-v15-turbo-Q4_K_M.gguf").write_bytes(b"x")
    monkeypatch.setenv("AMS_ACECPP_DIR", str(d))
    monkeypatch.setenv("AMS_ACECPP_MODELS", str(m))
    monkeypatch.setattr(acecpp.time, "sleep", lambda s: None)
    made, warnings = [], []

    class Engine:
        fp16, dit, proc, merging = True, None, None, False

        def __init__(self, folder, adapters, log=None, extra=(), env=None):
            pass

        start = stop = lambda self: None
        alive = lambda self: True  # noqa: E731
        get_json = lambda self, path: {}  # noqa: E731
        tail = lambda self: "ErrorOutOfDeviceMemory\n[DiT] FATAL: failed to allocate graph"  # noqa: E731

        def job(self, path, body, files=None, **k):
            made.append((path, "XL" if "-xl-" in body["synth_model"] else "Turbo"))
            if path == "/lm":
                return "application/json", json.dumps(dict(body, audio_codes=" ".join(["7"] * 900))).encode()
            if "-xl-" in body["synth_model"]:
                raise RuntimeError("The engine stopped.")
            return "audio/wav", b"done"
    monkeypatch.setattr(acecpp, "Server", Engine)
    run = lambda: acecpp.generate({"caption": "house", "seconds": 180, "seed": 1}, str(tmp_path / "l.wav"), engine="ace-step-cpp-xl",  # noqa: E731
                                  log=lambda *_: None, on_warning=warnings.append)
    if turbo:
        run()
        assert made == [("/lm", "XL"), ("/synth", "XL"), ("/synth", "Turbo")] and any("smaller Turbo model" in w for w in warnings)
    else:
        with pytest.raises(RuntimeError, match="Make it shorter"):
            run()
        assert made == [("/lm", "XL"), ("/synth", "XL")]


def test_the_merge_of_a_lora_is_shown_while_it_runs():
    import io
    srv = acecpp.Server.__new__(acecpp.Server)
    srv.lines, srv.dit, srv.fp16, srv.merging, seen = [], None, None, False, []
    srv.log = lambda _l: seen.append(srv.merging)
    srv.proc = type("P", (), {"stdout": io.BytesIO(b"[Adapter] merging on the CPU\n[Adapter] LoRA merged 256 pairs\n[Adapter] Merge time: 32290.0 ms\n")})()
    srv._read()
    assert seen == [True, True, False]


def test_the_log_says_how_long_a_step_took(monkeypatch):
    import io
    asked = []
    monkeypatch.setattr(acecpp.Server, "_note_memory", lambda self: asked.append(self.dit))
    clock = iter([100.0, 169.1, 238.0])
    monkeypatch.setattr(acecpp.time, "time", lambda: next(clock))
    srv = acecpp.Server.__new__(acecpp.Server)
    srv.lines, srv.dit, srv.fp16, srv.merging, srv.mark, seen = [], None, None, False, None, []
    srv.log = seen.append
    srv.proc = type("P", (), {"stdout": io.BytesIO(b"[DiT] Solver: ODE\n[DiT] Step 1/8 t=1.000\n[DiT] Step 2/8 t=0.9\n")})()
    srv._read()
    assert seen[1:] == ["[acestep.cpp] [DiT] Step 1/8 t=1.000 (69.1 s)", "[acestep.cpp] [DiT] Step 2/8 t=0.9 (68.9 s)"] and srv.dit == (2, 8)
    real = acecpp.time.monotonic() + 2
    while not asked and acecpp.time.monotonic() < real:
        acecpp.time.sleep(0.01)
    assert asked == [(2, 8)]                    # the graphics memory is looked at once per song


def test_the_log_says_how_much_graphics_memory_is_in_use(monkeypatch):
    from services import gpu_usage
    gb = 1024**3
    assert gpu_usage.parse_adapter_memory('[{"DedicatedUsage":0,"SharedUsage":0},{"DedicatedUsage":%d,"SharedUsage":%d}]' % (3.5 * gb, 0.75 * gb)) == (3.5, 0.75)
    assert gpu_usage.parse_adapter_memory('{"DedicatedUsage":%d,"SharedUsage":0}' % (2 * gb)) == (2.0, 0.0)
    assert [gpu_usage.parse_adapter_memory(x) for x in ("", "null", "[]", "[3]", '{"DedicatedUsage":0}')] == [None] * 5
    seen, srv = [], acecpp.Server.__new__(acecpp.Server)
    srv.log = seen.append
    for used in ((3.5, 0.75), None):
        monkeypatch.setattr(gpu_usage, "adapter_memory", lambda used=used: used)
        srv._note_memory()
    assert seen == ["[acestep.cpp] graphics memory during the song: 3.50 GB on the card, 0.75 GB in the computer's memory"]


@pytest.mark.parametrize("old, losses, sizes, models", [
    (True, 0, ["4"], ["XL"]), (True, 1, ["4", "1"], ["XL"] * 2), (True, 3, ["4", "1", "1", "1"], ["XL", "XL", "XL", "Turbo"]),
    (False, 0, [""], ["XL"]), (False, 1, ["", "1"], ["XL"] * 2)])
def test_a_card_that_is_reset_by_windows_gets_smaller_pieces_of_work(tmp_path, monkeypatch, old, losses, sizes, models):
    """The owner's 180 seconds with XL on the R9 290 (28.12.2026): "device lost" three times in the same way."""
    d, m = make_install(tmp_path)
    (m / "acestep-v15-turbo-Q4_K_M.gguf").write_bytes(b"x")
    if old:
        (m / ".planning-on-cpu").write_text("x")
    flag, log = tmp_path / "lose", tmp_path / "calls_pieces.jsonl"
    if losses:
        flag.write_text("x" * losses)
    for k, v in (("AMS_ACECPP_DIR", d), ("AMS_ACECPP_MODELS", m), ("AMS_ACECPP_LM", "0"), ("FAKE_CRASH_FILE", flag), ("FAKE_LOG", log)):
        monkeypatch.setenv(k, str(v))
    monkeypatch.delenv("GGML_VK_MAX_NODES_PER_SUBMIT", raising=False)
    real = acecpp.time.sleep
    monkeypatch.setattr(acecpp.time, "sleep", lambda s: real(min(s, 0.1)))
    warnings, lines = [], []
    song = {"caption": "techno", "seconds": 180, "seed": 7}
    acecpp.generate(song, str(tmp_path / "w.wav"), engine="ace-step-cpp-xl", log=lines.append, on_warning=warnings.append)
    made = calls(log)
    assert [c[3] for c in made] == sizes and ["XL" if "-xl-" in c[1]["synth_model"] else "Turbo" for c in made] == models
    assert any("smaller Turbo model" in w for w in warnings) == ("Turbo" in models)
    assert any("s after the start of the music model" in x for x in lines) == bool(losses)
    assert acecpp.pieces_remembered() == ((1 if losses == 0 else min(3, losses + 1)) if old else 0)      # an old card starts with what worked
