import io
import json

import httpx
import numpy as np
import pytest
import soundfile as sf

from services import elevenlabs, myvoice, revoice, soulx

SR = 44100


@pytest.fixture()
def home(tmp_path, monkeypatch):
    monkeypatch.setenv("AMS_HOME", str(tmp_path))
    monkeypatch.setattr(myvoice, "OWN", tmp_path / "my-voices")
    return tmp_path


def singing(seconds: float, seed: int = 1) -> np.ndarray:
    """syllables of different length and level"""
    rng, t = np.random.default_rng(seed), np.arange(int(seconds * SR)) / SR
    env, i = np.zeros(len(t)), 0
    while i < len(t):
        n, gap = int(rng.uniform(0.12, 0.5) * SR), int(rng.uniform(0.03, 0.2) * SR)
        env[i:i + n] = rng.uniform(0.3, 1.0)
        i += n + gap
    return (0.4 * env * np.sin(2 * np.pi * 220 * t)).astype(np.float32)


def answer(monkeypatch, handler):
    calls = []

    def request(method, url, **kw):
        calls.append((method, url, kw))
        r = handler(method, url, kw)
        return r
    monkeypatch.setattr(httpx, "request", request)
    return calls


def test_key_is_stored_and_removed(home):
    assert elevenlabs.key() == ""
    elevenlabs.set_key(" abc ")
    assert elevenlabs.key() == "abc"
    elevenlabs.set_key("")
    assert elevenlabs.key() == "" and not (home / "elevenlabs.json").exists()


def test_align_finds_a_late_or_early_answer():
    old = singing(6.0)
    for late in (0, 1105, 2205, -900):
        new = np.concatenate([np.zeros(late, np.float32), old]) if late >= 0 else old[-late:]
        y = elevenlabs.align(new * 0.5, old, SR)
        assert len(y) == len(old)
        c = [float(np.dot(old[5000:-5000], y[5000 + d:len(y) - 5000 + d])) for d in range(-300, 301, 10)]
        assert abs(int(np.argmax(c)) * 10 - 300) <= 100, late                     # within about 2 ms


def test_long_vocals_are_cut_in_a_pause():
    x = singing(60.0)
    x[int(24.0 * SR):int(25.0 * SR)] = 0
    p = elevenlabs.cut_points(x, SR, 40.0)
    assert p[0][0] == 0 and p[-1][1] == len(x) and all(a[1] == b[0] for a, b in zip(p, p[1:]))
    assert all(b - a <= 40.0 * SR for a, b in p) and 24.0 <= p[0][1] / SR <= 25.0


def test_convert_sends_the_singing_mode_and_keeps_the_length(home, monkeypatch):
    elevenlabs.set_key("secret")
    x = singing(5.0)
    src, out = str(home / "v.wav"), str(home / "o.wav")
    sf.write(src, np.stack([x, x], 1), SR)

    def handler(method, url, kw):
        sent, sr = sf.read(io.BytesIO(kw["files"]["audio"][1]), dtype="float32")
        b = io.BytesIO()
        sf.write(b, np.concatenate([np.zeros(1105, np.float32), sent]), sr, format="WAV")
        return httpx.Response(200, content=b.getvalue())
    calls = answer(monkeypatch, handler)
    elevenlabs.convert(src, "Voice123", out, shift=-12)
    method, url, kw = calls[0]
    assert (method, url) == ("POST", "https://api.elevenlabs.io/v1/voice-changer/Voice123")
    assert kw["data"] == {"model_id": "eleven_voice_changer_v2", "voice_changer_mode": "singing", "pitch_shift_semitones": "-12"}
    assert kw["headers"] == {"xi-api-key": "secret"}
    y, _ = sf.read(out)
    assert len(y) == len(x)


@pytest.mark.parametrize("status,detail,part", [
    (401, {"status": "invalid_api_key", "message": "x"}, "does not accept the key"),
    (401, {"status": "quota_exceeded", "message": "x"}, "credits are used up"),
    (401, {"status": "missing_permissions", "message": "x"}, "lacks a permission"),
    (400, {"status": "copyrighted_material_detected", "message": "x"}, "protected song"),
    (500, "strange", "(500): strange"),
])
def test_errors_are_explained(status, detail, part):
    assert part in elevenlabs.error_text(status, json.dumps({"detail": detail}))


def test_online_voice_is_an_own_voice_and_is_computed_online(home, monkeypatch):
    v = myvoice.add_online("Abc123", "Me online", "male")
    assert v["id"] == "el-Abc123" and [o["id"] for o in myvoice.own_voices()] == ["el-Abc123"]
    assert any(o["id"] == v["id"] for o in soulx.voices())
    assert revoice.online_id(v["id"]) == "Abc123" and revoice.online_id("f1-clear") == ""
    assert revoice.problem_with(v["id"]) == elevenlabs.NO_KEY
    seen = {}
    monkeypatch.setattr(elevenlabs, "convert", lambda s, i, o, r, c, shift: seen.update(voice=i, shift=shift) or o)
    monkeypatch.setattr(revoice.converter, "convert", lambda *a, **k: pytest.fail("not on this PC"))
    revoice.change(v["id"], "a.wav", "b.wav", 25, lambda t, f=None: None, lambda: False)
    assert seen == {"voice": "Abc123", "shift": 0}
    with pytest.raises(ValueError):
        myvoice.export_voice(v["id"], str(home / "x.amsvoice"))
    assert myvoice.rename(v["id"], "Other")["name"] == "Other" and myvoice.delete(v["id"])
    with pytest.raises(ValueError):
        myvoice.add_online("../x", "bad")


def test_routes_never_return_the_key(home, monkeypatch):
    from api.routes import myvoice as routes
    answer(monkeypatch, lambda m, u, k: httpx.Response(200, json={"voices": [
        {"voice_id": "p1", "name": "Stock", "category": "premade", "labels": {"gender": "female"}},
        {"voice_id": "c1", "name": "Me", "category": "cloned", "labels": {}}], "has_more": False, "character_count": 5, "character_limit": 10}))
    r = routes.elevenlabs_key(routes.KeyRequest(key="secret"))
    assert [v["voice_id"] for v in r["voices"]] == ["c1", "p1"] and "secret" not in json.dumps(r)
    s = routes.elevenlabs_state()
    assert s == {"connected": True, "credits": {"used": 5, "limit": 10}}


def test_a_wrong_key_is_not_stored(home, monkeypatch):
    from fastapi import HTTPException
    from api.routes import myvoice as routes
    answer(monkeypatch, lambda m, u, k: httpx.Response(401, json={"detail": {"status": "invalid_api_key", "message": "x"}}))
    with pytest.raises(HTTPException):
        routes.elevenlabs_key(routes.KeyRequest(key="bad"))
    assert elevenlabs.key() == ""


def test_an_answer_at_another_rate_is_resampled(home, monkeypatch):
    elevenlabs.set_key("secret")
    src, out = str(home / "v.wav"), str(home / "o.wav")
    sf.write(src, singing(3.0)[: 2 * 48000], 48000)

    def handler(method, url, kw):
        b = io.BytesIO()
        sf.write(b, singing(2.0), SR, format="WAV")
        return httpx.Response(200, content=b.getvalue())
    answer(monkeypatch, handler)
    elevenlabs.convert(src, "Voice123", out)
    y, sr = sf.read(out)
    assert sr == 48000 and len(y) == 2 * 48000


def test_the_example_of_a_voice_is_loaded_once_and_without_the_key(home, monkeypatch):
    elevenlabs.set_key("abc")

    def handler(method, url, kw):
        if url.endswith("/v1/voices/v1"):
            return httpx.Response(200, json={"preview_url": "https://files.example/v1.mp3"})
        if url.endswith("/v1/voices/v2"):
            return httpx.Response(200, json={"preview_url": None})
        assert "headers" not in kw                       # a public file: the key stays here
        return httpx.Response(200, content=b"mp3")
    calls = answer(monkeypatch, handler)
    f = elevenlabs.sample("v1")
    assert open(f, "rb").read() == b"mp3" and len(calls) == 2
    assert elevenlabs.sample("v1") == f and len(calls) == 2
    with pytest.raises(RuntimeError, match="no example"):
        elevenlabs.sample("v2")
    with pytest.raises(RuntimeError, match="damaged"):
        elevenlabs.sample("../x")


def shared(i, name, description="", **kw):
    return {"voice_id": i, "public_owner_id": f"o{i}", "name": name, "description": description, "gender": "male", "age": "young", "language": "en",
            "accent": "american", "descriptive": "raspy", "preview_url": f"https://x.test/{i}.mp3", "rate": 1.0, **kw}


def test_library_finds_real_rappers_only_and_adds_one(home, monkeypatch):
    elevenlabs.set_key("secret")

    def handler(m, u, k):
        if u.endswith("/v1/shared-voices"):
            return httpx.Response(200, json={"has_more": True, "voices": [
                shared("a1", "Just Yapping"), shared("a2", "Rick Rapier"), shared("a3", "Big D", "deep tone, Rapper"), shared("a4", "Dear", "rap", rate=3.0)]})
        if "/v1/voices/add/" in u:
            return httpx.Response(200, json={"voice_id": "new1"})
        return httpx.Response(200, content=b"mp3")
    calls = answer(monkeypatch, handler)
    r = elevenlabs.library(kind="rapper", gender="male")
    assert [v["voice_id"] for v in r["voices"]] == ["a3"] and not r["more"]
    assert calls[0][2]["params"]["gender"] == "male" and "age" not in calls[0][2]["params"]
    assert [v["voice_id"] for v in elevenlabs.library("x")["voices"]] == ["a1", "a2", "a3"]
    calls.clear()
    assert open(elevenlabs.sample("a3"), "rb").read() == b"mp3" and calls == [("GET", "https://x.test/a3.mp3", calls[0][2])] and "headers" not in calls[0][2]
    from api.routes import myvoice as routes
    v = routes.elevenlabs_library_add("a3")
    assert v["online_id"] == "new1" and v["library_id"] == "a3" and v["gender"] == "male" and calls[-1][1].endswith("/v1/voices/add/oa3/a3")


def test_clone_sends_the_recording_only_after_consent(home, monkeypatch):
    from fastapi import HTTPException
    from api.routes import myvoice as routes
    elevenlabs.set_key("secret")
    d = home / "my-voices" / "my-me"
    d.mkdir(parents=True)
    sf.write(d / "prompt.wav", singing(25), SR)
    sf.write(d / "train.wav", singing(130), SR)
    (d / "voice.json").write_text(json.dumps({"name": "Me", "gender": "female"}))
    calls = answer(monkeypatch, lambda m, u, k: httpx.Response(200, json={"voice_id": "c9", "requires_verification": False}))
    with pytest.raises(HTTPException):
        routes.elevenlabs_clone(routes.CloneRequest(voice="my-me"))
    assert not calls
    v = routes.elevenlabs_clone(routes.CloneRequest(voice="my-me", consent=True))
    sent = calls[0][2]["files"]
    assert v["id"] == "el-c9" and v["name"] == "Me" and calls[0][1].endswith("/v1/voices/add") and len(sent) == 3
    assert all(n == "files" and len(f[1]) < 8e6 for n, f in sent) and abs(sum(len(sf.read(io.BytesIO(f[1]))[0]) for _, f in sent) - 130 * SR) < 2


def test_a_described_voice(home, monkeypatch):
    import base64
    elevenlabs.set_key("secret")
    calls = answer(monkeypatch, lambda m, u, k: httpx.Response(200, json={"voice_id": "d1"} if u.endswith("/text-to-voice") else {
        "previews": [{"generated_voice_id": "g1", "audio_base_64": base64.b64encode(b"abc").decode(), "duration_secs": 4.2, "media_type": "audio/mpeg"}]}))
    with pytest.raises(RuntimeError):
        elevenlabs.design("short")
    v = elevenlabs.design("a raspy woman of about forty, soul")
    assert v[0]["id"] == "g1" and open(v[0]["file"], "rb").read() == b"abc"
    assert elevenlabs.design_add("g1", "Soul", "a raspy woman of about forty, soul", "female") == "d1" and calls[-1][2]["json"]["labels"] == {"gender": "female"}


def test_collections_of_the_account(home, monkeypatch):
    from api.routes import myvoice as routes
    elevenlabs.set_key("secret")

    def handler(m, u, k):
        if u.endswith("/collections"):
            return httpx.Response(200, json={"collections": [{"collection_id": "k1", "title": "Rap", "icon": "x", "permission_on_resource": "admin"}]})
        inside = k["params"].get("collection_id") == "k1"
        return httpx.Response(200, json={"voices": [{"voice_id": "a", "name": "A"}] + ([] if inside else [{"voice_id": "b", "name": "B"}]), "has_more": False})
    answer(monkeypatch, handler)
    assert routes.elevenlabs_collections() == {"collections": [{"id": "k1", "title": "Rap"}]}
    assert [v["voice_id"] for v in routes.elevenlabs_voices("k1")["voices"]] == ["a"] and len(routes.elevenlabs_voices()["voices"]) == 2
    answer(monkeypatch, lambda m, u, k: httpx.Response(401, json={"detail": {"status": "missing_permissions", "message": "x"}}))
    assert routes.elevenlabs_collections() == {"collections": []}
