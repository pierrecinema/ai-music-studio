"""My Voice: the user's own voices for the voice exchange (services/myvoice.py)."""
import os
import sys
import tempfile
import threading
import time
import uuid

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter()
_jobs: dict[str, dict] = {}


class CheckRequest(BaseModel):
    file: str                       # a WAV recorded by the app
    sung: bool = False              # a held note, not speech
    open_a: bool = False            # the note is sung on "aaah": say too when it was sung with a thin voice


@router.get("")
async def list_voices():
    from services import myvoice
    from services.revoice import Converter, quick_card
    # convert: why the voice exchange (Seed-VC) cannot be used yet (None: it can)
    # quick: a graphics card (NVIDIA, or AMD over Vulkan) does the voice exchange
    return {"voices": myvoice.own_voices(), "convert": Converter.available(), "quick": quick_card(), "folder": str(myvoice.OWN)}


class KeyRequest(BaseModel):
    key: str = ""                   # "" disconnects


class OnlineVoiceRequest(BaseModel):
    voice_id: str
    name: str
    gender: str = ""


@router.get("/elevenlabs")
def elevenlabs_state():
    """is an account connected, and its credits (the key itself is never sent to the screen)"""
    from services import elevenlabs
    on = bool(elevenlabs.key())
    return {"connected": on, "credits": elevenlabs.credits() if on else None}


@router.post("/elevenlabs/key")
def elevenlabs_key(req: KeyRequest):
    from services import elevenlabs
    k = req.key.strip()
    try:
        voices = elevenlabs.account_voices(k) if k else []      # a wrong key is not stored
    except RuntimeError as e:
        raise HTTPException(400, str(e))
    elevenlabs.set_key(k)
    return {"connected": bool(k), "voices": voices}


@router.get("/elevenlabs/collections")
def elevenlabs_collections():
    from services import elevenlabs
    return {"collections": elevenlabs.collections()}


@router.get("/elevenlabs/voices")
def elevenlabs_voices(collection: str = ""):
    from services import elevenlabs
    try:
        return {"voices": elevenlabs.account_voices(collection=collection)}
    except RuntimeError as e:
        raise HTTPException(400, str(e))


@router.post("/elevenlabs/voices/{voice_id}/sample")
def elevenlabs_sample(voice_id: str):
    from services import elevenlabs
    try:
        return {"file": elevenlabs.sample(voice_id)}
    except RuntimeError as e:
        raise HTTPException(400, str(e))


@router.post("/elevenlabs/add")
def elevenlabs_add(req: OnlineVoiceRequest):
    from services import myvoice
    try:
        return myvoice.add_online(req.voice_id, req.name, req.gender)
    except ValueError as e:
        raise HTTPException(400, str(e))


class CloneRequest(BaseModel):
    voice: str                      # a voice of My Voice
    consent: bool = False           # "the recordings may be sent, and it is my voice or I have the permission"


class DesignRequest(BaseModel):
    description: str


class DesignAddRequest(DesignRequest):
    id: str
    name: str
    gender: str = ""


@router.get("/elevenlabs/library")
def elevenlabs_library(search: str = "", gender: str = "", age: str = "", language: str = "", kind: str = "", page: int = 0):
    from services import elevenlabs
    try:
        return elevenlabs.library(search, gender, age, language, kind, page)
    except RuntimeError as e:
        raise HTTPException(400, str(e))


@router.post("/elevenlabs/library/{voice_id}/add")
def elevenlabs_library_add(voice_id: str):
    from services import elevenlabs, myvoice
    try:
        v = elevenlabs.library_add(voice_id)
        return myvoice.add_online(v["voice_id"], v["name"], v["gender"], library_id=voice_id)
    except (RuntimeError, ValueError) as e:
        raise HTTPException(400, str(e))


@router.post("/elevenlabs/clone")
def elevenlabs_clone(req: CloneRequest):
    from services import elevenlabs, myvoice
    if not req.consent:
        raise HTTPException(400, "Agree first that the recordings may be sent to ElevenLabs.")
    mine = next((v for v in myvoice.own_voices() if v["id"] == req.voice and not v.get("online")), None)
    folder = myvoice.voice_dir(req.voice)
    if mine is None or folder is None:
        raise HTTPException(404, "No such voice.")
    try:
        made = elevenlabs.clone(folder, mine["name"], mine.get("gender", ""))
        return {**myvoice.add_online(made["voice_id"], mine["name"], mine.get("gender", "")), "verify": made["verify"]}
    except (RuntimeError, ValueError) as e:
        raise HTTPException(400, str(e))


@router.post("/elevenlabs/design")
def elevenlabs_design(req: DesignRequest):
    from services import elevenlabs
    try:
        return {"voices": elevenlabs.design(req.description)}
    except RuntimeError as e:
        raise HTTPException(400, str(e))


@router.post("/elevenlabs/design/add")
def elevenlabs_design_add(req: DesignAddRequest):
    from services import elevenlabs, myvoice
    name = req.name.strip() or "ElevenLabs"
    try:
        return myvoice.add_online(elevenlabs.design_add(req.id, name, req.description, req.gender), name, req.gender)
    except (RuntimeError, ValueError) as e:
        raise HTTPException(400, str(e))


@router.post("/check")
async def check(req: CheckRequest):
    """the level of one recording: for the meter and the hint under it (too loud, too quiet, noisy room)"""
    from services import myvoice
    if not os.path.isfile(req.file):
        raise HTTPException(404, "The recording is not there.")
    try:
        return myvoice.quality(myvoice._load(req.file), sung=req.sung, open_a=req.open_a)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(400, f"The recording could not be read: {e}")


class BuildRequest(BaseModel):
    name: str
    speech: list[str]               # WAV files, the sentences read
    sung: list[str] = []            # WAV files, a few sung notes (optional)
    gender: str = ""                # male / female / "" (found out from the recording)


@router.post("")
async def create(req: BuildRequest):
    from services import myvoice
    for p in [*req.speech, *req.sung]:
        if not os.path.isfile(p):
            raise HTTPException(404, "A recording is not there any more: record it again.")
    try:
        print(f"[myvoice] making a voice from {len(req.speech)} spoken and {len(req.sung)} sung recordings", file=sys.stderr, flush=True)
        made = myvoice.build(req.name, req.speech, req.sung, req.gender)
        print(f"[myvoice] voice saved, {made['recorded']} s of recordings", file=sys.stderr, flush=True)
        return made
    except ValueError as e:
        raise HTTPException(400, str(e))


class UploadRequest(BaseModel):
    name: str
    files: list[str]                # audio files with only the voice
    gender: str = ""
    permission: bool = False        # confirmed: the user's own voice, or they may use it


@router.post("/upload")
def upload(req: UploadRequest):
    """a voice from audio files, without a training"""
    from services import myvoice
    if not req.files or not all(os.path.isfile(f) for f in req.files):
        raise HTTPException(404, "The file is not there.")
    try:
        made = myvoice.upload(req.name, req.files, req.gender, req.permission)
        print(f"[myvoice] voice from {len(req.files)} audio file(s) saved, {made['recorded']} s", file=sys.stderr, flush=True)
        return made
    except ValueError as e:
        raise HTTPException(400, str(e))


class SingingRequest(BaseModel):
    sung: list[str]                 # WAV files, sung notes


@router.post("/{voice_id}/singing")
async def add_singing(voice_id: str, req: SingingRequest):
    """more sung notes for a voice that exists (the sentences are kept); it is trained again afterwards"""
    from services import myvoice
    for p in req.sung:
        if not os.path.isfile(p):
            raise HTTPException(404, "A recording is not there any more: record it again.")
    if any(j.get("train") == voice_id and j["status"] == "running" for j in _jobs.values()):
        raise HTTPException(409, "A voice is being trained already.")
    for j in _jobs.values():
        if j.get("fit") == voice_id:
            j["cancel"] = True                               # it measures against the recording that changes now
    try:
        made = myvoice.add_singing(voice_id, req.sung)
        print(f"[myvoice] {len(req.sung)} sung recordings added, {made['recorded']} s in all", file=sys.stderr, flush=True)
        return made
    except ValueError as e:
        raise HTTPException(400, str(e))


class RenameRequest(BaseModel):
    name: str


@router.post("/{voice_id}/rename")
async def rename_voice(voice_id: str, req: RenameRequest):
    from services import myvoice
    try:
        return myvoice.rename(voice_id, req.name)
    except ValueError as e:
        raise HTTPException(400, str(e))


class GenderRequest(BaseModel):
    gender: str


@router.post("/{voice_id}/gender")
async def set_voice_gender(voice_id: str, req: GenderRequest):
    from services import myvoice
    try:
        return myvoice.set_gender(voice_id, req.gender)
    except ValueError as e:
        raise HTTPException(400, str(e))


class PitchRequest(BaseModel):
    shift: int


@router.post("/{voice_id}/pitch")
async def set_voice_pitch(voice_id: str, req: PitchRequest):
    from services import myvoice
    try:
        return myvoice.set_pitch(voice_id, req.shift)
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/warmup")
async def warmup():
    """load the voice exchange in the background (while the user records), so that the test does not wait for it"""
    from services import revoice
    if revoice.Converter.available():
        return {"started": False}

    def work():
        try:
            with revoice.converter.lock:
                revoice.converter._start(lambda t: None)
        except Exception as e:  # noqa: BLE001 - the test shows the real error
            print(f"[myvoice] warm-up: {e}", flush=True)

    threading.Thread(target=work, daemon=True).start()
    return {"started": True}


class PathRequest(BaseModel):
    path: str


@router.post("/import")
async def import_file(req: PathRequest):
    from services import myvoice
    if not os.path.isfile(req.path):
        raise HTTPException(404, "The file is not there.")
    try:
        return myvoice.import_voice(req.path)
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/{voice_id}/export")
async def export_file(voice_id: str, req: PathRequest):
    from services import myvoice
    try:
        return {"file": myvoice.export_voice(voice_id, req.path)}
    except ValueError as e:
        raise HTTPException(404, str(e))
    except OSError as e:
        raise HTTPException(400, f"The file could not be written: {e}")


@router.delete("/{voice_id}")
async def remove(voice_id: str):
    from services import myvoice
    if not myvoice.delete(voice_id):
        raise HTTPException(404, "No such voice.")
    return {"deleted": voice_id}


class TestRequest(BaseModel):
    steps: int = 20             # the sample is only offered with an NVIDIA card (quick there): near the 25 steps of a song


@router.post("/{voice_id}/test")
async def test(voice_id: str, req: TestRequest):
    """A sung line of a built-in voice turned into this voice: to hear what the voice can do (a few minutes on a processor)."""
    from services import myvoice, revoice, soulx
    d = myvoice.voice_dir(voice_id)
    if d is None:
        raise HTTPException(404, "No such voice.")
    problem = revoice.problem_with(voice_id, song=False)
    if problem:
        raise HTTPException(503, problem)
    gender = revoice.voice_gender(voice_id)
    pick = next((v for v in soulx.voices() if not v.get("own") and (not gender or v.get("gender") == gender) and v.get("demo")), None)
    if not pick:
        raise HTTPException(404, "There is no example voice to turn.")
    jid = uuid.uuid4().hex[:10]
    job = {"id": jid, "status": "running", "progress": 0, "text": "Starting", "error": None, "result": None, "started": time.time()}
    _jobs[jid] = job

    def work():
        try:
            import soundfile as sf
            out = os.path.join(tempfile.gettempdir(), f"myvoice-test-{jid}.wav")
            src = os.path.join(tempfile.gettempdir(), f"myvoice-test-{jid}-src.wav")
            data, sr = sf.read(pick["demo"], dtype="float32", always_2d=True)
            a, b = revoice.pick_excerpt(data, sr, 10.0 if revoice.online_id(voice_id) else 4.0)     # the part with the most singing (4 s: slow on a processor)
            sf.write(src, data[a:b], sr)
            try:
                revoice.change(voice_id, src, out, max(3, min(32, req.steps)),
                               lambda t, f=None: job.update(text=t, progress=round(f * 100) if f is not None else 30), lambda: bool(job.get("cancel")))
            finally:
                try:
                    os.remove(src)
                except OSError:
                    pass
            import shutil
            keep = str(d / "test.wav")                           # kept: listening again does not compute again
            shutil.copyfile(out, keep)
            job.update(status="done", progress=100, text="Done", result={"file": keep, "source": pick["demo"]})
        except Exception as e:  # noqa: BLE001
            job.update(status="cancelled" if str(e) == "Cancelled" else "error", error=str(e))

    threading.Thread(target=work, daemon=True).start()
    return {"jobId": jid}


@router.post("/{voice_id}/train")
async def train(voice_id: str):
    """teach the voice exchange this voice (services/voicetrain.py): some minutes, once per voice"""
    from services import myvoice, revoice, voicetrain
    d = myvoice.voice_dir(voice_id)
    if d is None or not (d / "prompt.wav").exists():
        raise HTTPException(404, "No such voice.")
    problem = revoice.Converter.available()
    if problem:
        raise HTTPException(503, problem)
    if any(j.get("train") and j["status"] == "running" for j in _jobs.values()):
        raise HTTPException(409, "A voice is being trained already.")
    jid = uuid.uuid4().hex[:10]
    job = {"id": jid, "status": "running", "progress": 0, "text": "Starting", "error": None, "result": None, "started": time.time(), "train": voice_id}
    _jobs[jid] = job

    def work():
        try:
            for j in _jobs.values():
                if j.get("fit") == voice_id:
                    j["cancel"] = True                           # it measures the training that is replaced now
            f = voicetrain.train(str(d / "prompt.wav"), lambda p, t, rest=None: job.update(progress=round(p * 100), text=t, left=rest), lambda: bool(job.get("cancel")))
            myvoice.set_fit(voice_id, None)                      # and the sample goes: it was made without the training
            if revoice.quick_card():
                _start_fit(voice_id)                             # in the background: the voice can be used already
            job.update(status="done", progress=100, text="Done", result={"file": f, "source": ""})
        except Exception as e:  # noqa: BLE001
            print(f"[voice training] {e}", file=sys.stderr, flush=True)
            job.update(status="cancelled" if str(e) == "Cancelled" else "error", error=str(e))

    threading.Thread(target=work, daemon=True).start()
    return {"jobId": jid}


def _song_running() -> bool:
    """is a song made or changed at the moment? Then the graphics card is not for the measurement"""
    from api.routes import music_gen
    return any(j.get("status") in ("queued", "running") for j in list(music_gen._jobs.values()))


def _start_fit(voice_id: str) -> str:
    """find the best setting of a trained voice (services/voicefit.py) in the background; the id of the job"""
    from services import voicefit
    old = next((j for j in _jobs.values() if j.get("fit") == voice_id and j["status"] == "running" and not j.get("cancel")), None)
    if old:
        return old["id"]
    jid = uuid.uuid4().hex[:10]
    job = {"id": jid, "status": "running", "progress": 0, "text": "Starting", "error": None, "result": None, "started": time.time(), "fit": voice_id}
    _jobs[jid] = job

    def work():
        try:
            voicefit.fit(voice_id, lambda p, t: job.update(progress=round(p * 100), text=t), lambda: bool(job.get("cancel")), _song_running)
            job.update(status="done", progress=100, text="Done")
        except Exception as e:  # noqa: BLE001 - the voice works without it
            print(f"[voice fit] {e}", file=sys.stderr, flush=True)
            job.update(status="cancelled" if str(e) == "Cancelled" else "error", error=str(e))

    threading.Thread(target=work, daemon=True).start()
    return jid


@router.post("/{voice_id}/fit")
async def fit(voice_id: str):
    """measure again which setting makes a trained voice most like its recording"""
    from services import myvoice, revoice
    d = myvoice.voice_dir(voice_id)
    if d is None or not (d / "trained.npz").exists():
        raise HTTPException(404, "Train the voice first.")
    problem = revoice.Converter.available()
    if problem:
        raise HTTPException(503, problem)
    return {"jobId": _start_fit(voice_id)}


@router.get("/fitting")
async def fitting():
    """the measurements that run or wait"""
    return {"jobs": [{"id": j["id"], "fit": j["fit"], "progress": j["progress"]} for j in _jobs.values() if j.get("fit") and j["status"] == "running"]}


@router.get("/training")
async def training():
    """the training that is running (the page was left and opened again)"""
    return {"job": next((j for j in _jobs.values() if j.get("train") and j["status"] == "running"), None)}


@router.post("/jobs/{jid}/cancel")
async def job_cancel(jid: str):
    job = _jobs.get(jid)
    if not job:
        raise HTTPException(404, "No such job.")
    job["cancel"] = True
    return {"ok": True}


@router.get("/jobs/{jid}")
async def job_state(jid: str):
    job = _jobs.get(jid)
    if not job:
        raise HTTPException(404, "No such job.")
    return job
