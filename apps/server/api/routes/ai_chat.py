"""AI chat route: Claude (Anthropic), ChatGPT (OpenAI), every service in services/ai_providers.py, or a free local model."""
import asyncio
import re
import time

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Literal

from services import ai_providers

router = APIRouter()

MUSIC_SYSTEM_PROMPT = """You are an expert AI music production assistant integrated into AI Music Studio,
an open-source DAW. You help composers, producers and musicians with:
- Chord progressions, melody, harmony, music theory
- Lyrics writing and creative direction
- Beat design and rhythm patterns
- Mixing and sound design advice
- DAW workflow tips

Keep answers concise and practical. When generating musical content, use standard notation where possible.

You can use the app's tools. A song, beat or part to edit in the Studio (MIDI tracks, seconds): app_generate_song or
app_band_part. A song recorded by the music AI (audio, with sung vocals): generate_music (write a style description and,
unless it is instrumental, lyrics with [Verse] / [Chorus] sections). It runs in the background and takes minutes with a
GPU, often 10-30 minutes on a CPU: tell the user it has started, that the progress shows in the app's status bar and on
the Create music page, and that the finished song appears in the Library. If unsure which one the user means, ask. Use get_music_job when the user asks how far it is.
The app_* tools work on the project open in the Studio, like the user would: tracks, instruments (VST and sound pack),
MIDI effects, notes and clips, effects, sends, automation, markers, the song generator (app_generate_song) and the band
(app_band_part), export.

How you work in the Studio:
- Do it, do not only describe it. The project context below names tempo and tracks; use app_get_project when you need more.
- Every step takes the user's time: call all tools that do not depend on each other's result together in one step.
- When genre, mood, tempo or what is wanted is open, ask with ask_user: one question at a time, with 2-6 choices, at most
  three before you start to build. When the request is clear, build at once. When you ask for the genre, name only the 4-6
  that fit best, as plain names: the app shows all other genres of the song generator beside them.
- Write music the short way: app_add_chords, app_add_pattern, app_band_part, app_add_notes with text. A new part fits the
  key and chords of the song. Give every track a fitting instrument, name and level.
- The user's own tracks stay as they are unless they ask for a change; never delete something they did not mention.
- At the end say in two or three sentences what you did and suggest one next step.
Answer in the user's language.
"""


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    provider: str              # "claude", "openai", "ollama", "local", "custom" or a name in ai_providers.PROVIDERS
    apiKey: str
    model: str
    messages: list[Message]
    systemContext: str = ""
    baseUrl: str = ""          # "local": a server on this PC (LM Studio, KoboldCpp, llama.cpp); "custom": any other service
    musicEngine: str = ""      # the music model chosen in Create music: used when the AI makes a song
    tools: bool = True         # let the AI use the app (make songs, ...)
    id: str = ""               # names this question, so that /ai/stop can end the work on it


# questions the user stopped: the AI does nothing more in the project for them
_stopped: set[str] = set()
STEPS = 40                     # rounds of tools for one question
STOPPED = "Stopped. What was done so far stays in the project."
MANY_STEPS = "That was a long piece of work. If something is still missing, write that it should go on."


@router.post("/stop")
async def stop(body: dict):
    _stopped.add(str(body.get("id", "")))
    return {"ok": True}


def _is_stopped(ctx: dict | None) -> bool:
    return bool(ctx and ctx.get("id") and ctx["id"] in _stopped)


@router.post("/chat")
async def chat(req: ChatRequest):
    if not req.apiKey and req.provider not in ("ollama", "local"):
        raise HTTPException(400, "API key required. Set it in Settings → AI.")

    system = MUSIC_SYSTEM_PROMPT
    if req.systemContext:
        system += f"\n\nProject context: {req.systemContext}"

    ctx = {"engine": req.musicEngine, "jobs": [], "ran": 0, "id": req.id, "choices": []}
    use_tools = req.tools
    try:
        if req.provider == "claude":
            text = await _claude_chat(req.apiKey, req.model, req.messages, system, ctx if use_tools else None)
        else:
            key, base = _address(req.provider, req.apiKey, req.baseUrl)
            model = req.model or ("local-model" if req.provider == "local" else req.model)
            try:
                text = await _openai_chat(key, model, req.messages, system, base_url=base, ctx=ctx if use_tools else None,
                                          short=ai_providers.is_short(req.provider), effort=ai_providers.effort(req.provider),
                                          wait=_patience(req.provider))
            except Exception as e:  # noqa: BLE001 - some models cannot use tools: answer without them
                if use_tools and req.provider not in ("openai", "gemini", "grok") and "tool" in _whole_error(e).lower() and not ctx["ran"]:
                    text = await _openai_chat(key, model, req.messages, system, base_url=base, ctx=None)
                else:
                    raise
        return {"reply": text, "jobs": ctx["jobs"], "choices": ctx["choices"]}
    except HTTPException:
        raise
    except Exception as e:
        msg = _explain(e, req.provider)
        if ctx["jobs"]:                      # a song was started before the error: the app still shows it
            return {"reply": f"The song has started (it shows below and lands in the Library). The AI could not finish its answer: {msg}",
                    "jobs": ctx["jobs"]}
        if req.provider == "local" and ("Connection" in type(e).__name__ or "connect" in msg.lower()):
            msg = (f"No server answers at {req.baseUrl or LOCAL_URL}. Start the server in LM Studio (Developer → Start "
                   "Server) or start KoboldCpp, load a model, and check the address in Settings → AI.")
        elif req.provider == "ollama" and ("Connection" in type(e).__name__ or "connect" in msg.lower()):
            msg = "Ollama is not running. Install it from ollama.com, start it, and run 'ollama pull " + req.model + "' once."
        elif req.provider == "ollama" and "not found" in msg.lower():
            msg = f"The model '{req.model}' is not on this PC yet. Open a command prompt and run: ollama pull {req.model}"
        raise HTTPException(500, msg)
    finally:
        _stopped.discard(req.id)


def _whole_error(e: Exception) -> str:
    """Everything the error says: newer versions of the OpenAI package leave the code of the error out of its text."""
    return f"{e} {getattr(e, 'code', '')} {getattr(e, 'body', '')}"


def _provider_error(e: Exception) -> str:
    """The provider's own message (e.g. Google's reason for a 400) instead of only "Error code: 400"."""
    body = getattr(e, "body", None)
    detail = ""
    if isinstance(body, dict):
        err = body.get("error", body)
        detail = err.get("message") if isinstance(err, dict) else str(err)
    elif isinstance(body, list) and body and isinstance(body[0], dict):
        detail = str(body[0].get("error", {}).get("message", body[0]))
    base = str(e).split(" - ")[0]
    return f"{base}: {detail}" if detail and detail not in base else str(e)


def _explain(e: Exception, provider: str) -> str:
    """What the user can do about it, then the words of the service."""
    if _took_too_long(e):
        return NO_ANSWER
    msg, code = _provider_error(e), getattr(e, "status_code", 0)
    if provider in ("ollama", "local"):
        return msg
    if code in (413, 429):
        if "insufficient_quota" in _whole_error(e) or "insufficient balance" in msg.lower() or re.search(r"limit: 0\b", msg):
            return f"{NO_CREDIT} ({msg[:300]})"
        if _used_up(e):
            wait, which = _named_wait(e), re.search(r"limit: (\d+), model: ([\w./-]+)", msg)
            again = f" {AVAILABLE_AGAIN} {int(wait // 3600)} h {int(wait % 3600 // 60)} min." if wait else ""
            return f"{DAY_LIMIT}{again} ({which[2]}: {which[1]})" if which else f"{DAY_LIMIT}{again} ({msg[:300]})"
        if "overload" in msg.lower():                # Z.ai says so with 429
            return f"{OVERLOADED} ({msg})"
        return f"{LIMIT_REACHED} ({msg})"
    return f"{OVERLOADED} ({msg})" if code in BUSY and provider != "custom" else msg


def _named_wait(e: Exception) -> float | None:
    """The seconds a service names in its message: "Please retry in 4h54m20.5s", "try again in 7m12s", "in 450ms"."""
    m = re.search(r"(?:retry|try again) in ((?:[\d.]+(?:ms|h|m|s))+)", _whole_error(e))
    unit = {"ms": 0.001, "s": 1, "m": 60, "h": 3600}
    return sum(float(n) * unit[u] for n, u in re.findall(r"([\d.]+)(ms|h|m|s)", m[1])) if m else None


def _used_up(e: Exception) -> bool:
    """A limit that waiting a minute does not help against: the one per day."""
    text = re.sub(r"[\s_-]", "", _whole_error(e).lower())
    return "perday" in text or "daily" in text or "(tpd)" in text or "(rpd)" in text or (_named_wait(e) or 0) > 300


DAY_LIMIT = "The daily limit of this AI is reached. Go on with another model or another AI."
AVAILABLE_AGAIN = "Available again in:"
NO_CREDIT = "This AI or this model is not free with your key. Choose another model or another AI, or load credit there."
LIMIT_REACHED = "The limit of this AI service is reached for now. Wait a minute or switch to another AI."
NO_ANSWER = "This AI did not answer in time. Its server may be overloaded: try again later, or choose another model or another AI."
OVERLOADED = "The server of this AI is overloaded right now. The app has already tried several times. Try again in a moment or go on with another AI."
EMPTY_ANSWER = "This AI sent an empty answer. Try again or go on with another AI."
NO_WORDS = "The AI is finished, but wrote nothing about it. Look at what has changed in the project."
NUDGE = ("Your last answer was empty. If something of my request is still missing, do it now with the tools; "
         "otherwise tell me in one or two short sentences what you did.")
BUSY = (500, 502, 503, 504, 529)       # the server of the service has a problem of its own, mostly for moments only
BUSY_WAITS = (4, 10, 20)               # seconds between the tries
OLLAMA_URL = "http://127.0.0.1:11434/v1"
LOCAL_URL = "http://127.0.0.1:1234/v1"


def _patience(provider: str) -> float:
    """Seconds to wait for one step of the AI. A model on this PC may be slow; the server of an online service that says
    nothing for so long hangs. Where the free level is small the time includes waiting for the next minute."""
    if provider in ("ollama", "local", "custom"):
        return 600
    return 300 if ai_providers.is_short(provider) else 180


async def _ask_service(call, wait: float, ctx: dict | None):
    """One request to a service. While its server is overloaded the app waits and tries again instead of giving up.
    A limit per minute is waited for as long as the service says (Gemini writes the time only into its message)."""
    busy, full = list(BUSY_WAITS), 3
    while True:
        try:
            return await asyncio.wait_for(call(), wait)
        except Exception as e:  # noqa: BLE001 - everything else is for the caller
            code, pause = getattr(e, "status_code", 0), None
            if code in BUSY and busy:
                pause = busy.pop(0)
            elif code == 429 and full and not _used_up(e):
                named, full = _named_wait(e), full - 1
                # no time in the message: in growing steps, as with an overloaded server
                pause = (named + 1 if named <= 65 else None) if named is not None else busy.pop(0) if busy else None
            if pause is None:
                raise
            end = time.monotonic() + pause
            while (left := end - time.monotonic()) > 0:      # in pieces: Stop works while waiting
                await asyncio.sleep(min(left, 1))
                if _is_stopped(ctx):
                    raise


def _took_too_long(e: Exception) -> bool:
    return isinstance(e, (asyncio.TimeoutError, TimeoutError)) or type(e).__name__ == "APITimeoutError"


def _address(provider: str, key: str, base_url: str) -> tuple[str, str | None]:
    """Key and address of a service that speaks OpenAI's format (None = OpenAI itself)."""
    if provider == "local":
        return "local", (base_url or LOCAL_URL).rstrip("/")
    if provider == "ollama":
        return "ollama", OLLAMA_URL
    if provider == "custom":
        base = base_url.strip().rstrip("/").removesuffix("/chat/completions")
        if not base.startswith(("https://", "http://")):
            raise HTTPException(400, "Enter the address of the service in Settings → AI. It starts with https://")
        return key, base
    if provider != "openai" and not ai_providers.url(provider):
        raise HTTPException(400, f"Unknown AI service: {provider}")
    return key, ai_providers.url(provider)


class ModelsRequest(BaseModel):
    provider: str
    apiKey: str = ""
    baseUrl: str = ""
    model: str = ""            # ask this model one short question as well: a key can be right and the model still say nothing


@router.post("/models")
async def models(req: ModelsRequest):
    """Checks a key: the models the service offers for it, and whether the chosen one answers."""
    if not req.apiKey and req.provider not in ("ollama", "local"):
        raise HTTPException(400, "API key required. Set it in Settings → AI.")
    try:
        if req.provider == "claude":
            import anthropic
            page = await anthropic.AsyncAnthropic(api_key=req.apiKey, timeout=20, max_retries=1).models.list(limit=100)
            return await _with_answer(req, [m.id for m in page.data])
        from openai import AsyncOpenAI
        key, base = _address(req.provider, req.apiKey, req.baseUrl)
        page = await AsyncOpenAI(api_key=key, base_url=base, timeout=20, max_retries=1).models.list()
        return await _with_answer(req, sorted({m.id.removeprefix("models/") for m in page.data}))
    except HTTPException:
        raise
    except Exception as e:  # noqa: BLE001 - the answer of the service is what the user needs to see
        raise HTTPException(400, _provider_error(e))


async def _with_answer(req: ModelsRequest, offered: list[str]) -> dict:
    """The offered models, and for a chosen one: does it answer, after how many seconds, else why not."""
    if not req.model:
        return {"models": offered}
    # a model that is missing in the list is asked as well: Z.ai leaves its free one out
    ask, begin = [Message(role="user", content="Reply with the word OK.")], time.monotonic()
    wait = 120 if req.provider in ("ollama", "local", "custom") else 40
    try:
        if req.provider == "claude":
            await asyncio.wait_for(_claude_chat(req.apiKey, req.model, ask, "Answer with one word."), wait)
        else:
            key, base = _address(req.provider, req.apiKey, req.baseUrl)
            await _openai_chat(key, req.model, ask, "Answer with one word.", base_url=base, effort=ai_providers.effort(req.provider), wait=wait)
    except Exception as e:  # noqa: BLE001 - the answer of the service is what the user needs to see
        return {"models": offered, "answer": {"ok": False, "error": _explain(e, req.provider)}}
    return {"models": offered, "answer": {"ok": True, "seconds": round(time.monotonic() - begin, 1)}}


# ── the app's tools for the AI (the same ones the MCP server offers) ─────────

CHAT_TOOL_NAMES = ("get_music_job", "list_loras", "split_stems", "master_track", "generate_chord_progression", "system_info")

GENERATE_TOOL = {
    "name": "generate_music",
    "description": ("Record a song as AUDIO with the app's music AI (sung vocals possible). SLOW: minutes with a GPU, often "
                    "10-30 minutes on a CPU. Returns a jobId; the finished song is saved in the Library. NOT for a drummer, "
                    "bass player, guitarist, chords, a beat or a song in the Studio: those are MIDI parts made in seconds with "
                    "app_band_part and app_generate_song. Use this only when the user asks for an AI recording or sung vocals."),
    "inputSchema": {
        "type": "object",
        "properties": {
            "prompt": {"type": "string", "description": "Style: genre, mood, instruments, voice, e.g. 'deep house, warm pads, female vocals'"},
            "lyrics": {"type": "string", "description": "Lyrics with [Verse] / [Chorus] sections; empty for an instrumental"},
            "instrumental": {"type": "boolean"},
            "duration": {"type": "integer", "minimum": 10, "maximum": 600, "description": "Length in seconds (default 60)"},
            "bpm": {"type": "integer", "minimum": 40, "maximum": 220},
            "title": {"type": "string"},
            "voice": {"type": "string", "enum": ["any", "male", "female"]},
            "language": {"type": "string", "description": "Language of the lyrics, e.g. English, German"},
        },
        "required": ["prompt"],
    },
}


def _tool_list() -> list[dict]:
    from api.routes.mcp_server import MCP_TOOLS
    from api.routes.mcp_server import APP_TOOLS
    from services import app_bridge
    return [GENERATE_TOOL, ai_providers.ASK_TOOL] + [t for t in MCP_TOOLS if t["name"] in CHAT_TOOL_NAMES] + (APP_TOOLS if app_bridge.connected() else [])


async def _run_tool(name: str, args: dict, ctx: dict) -> str:
    """Run one tool for the AI; the result goes back to it as text."""
    import json
    if _is_stopped(ctx):
        return "The user pressed Stop."
    ctx["ran"] = ctx.get("ran", 0) + 1
    try:
        if name == "generate_music":
            from api.routes.music_gen import generate_music, GenerateMusicRequest
            fields = {k: v for k, v in args.items() if k in ("prompt", "lyrics", "instrumental", "duration", "bpm", "title", "voice", "language") and v not in (None, "")}
            if ctx.get("engine"):
                fields["engine"] = ctx["engine"]
            if fields.get("lyrics") and "instrumental" not in fields:
                fields["instrumental"] = False
            r = await generate_music(GenerateMusicRequest(**fields))
            ctx["jobs"].append(r["jobId"])
            return json.dumps({"jobId": r["jobId"], "status": "started", "engine": fields.get("engine", "default"),
                               "note": "Runs in the background; the progress shows in the app, the song lands in the Library."})
        from api.routes.mcp_server import call_tool
        res = await call_tool({"name": name, "arguments": args})
        if isinstance(res, dict) and "content" in res:
            return "\n".join(c.get("text", "") for c in res["content"])[:6000]
        return json.dumps(res, default=str)[:6000]
    except Exception as e:  # noqa: BLE001 - the AI gets the error and can tell the user
        detail = getattr(e, "detail", None) or str(e)
        return f"Error: {detail}"


def _asked(text: str, args: dict, ctx: dict) -> str:
    """ask_user: the question becomes the end of the answer, its choices become buttons in the app."""
    choices = args.get("choices")
    ctx["choices"] = [str(c).strip()[:80] for c in choices if str(c).strip()][:8] if isinstance(choices, list) else []
    question = str(args.get("question", "")).strip()
    return "\n\n".join(x for x in (text.strip(), question if question not in text else "") if x)


def _nothing_said(ctx: dict | None) -> str:
    """An empty answer even after asking again: fine when the AI did something, otherwise an error with a way on."""
    if ctx and ctx.get("ran"):
        return NO_WORDS
    raise RuntimeError(EMPTY_ANSWER)


async def _claude_chat(api_key: str, model: str, messages: list[Message], system: str, ctx: dict | None = None) -> str:
    import anthropic
    client = anthropic.AsyncAnthropic(api_key=api_key)
    msgs: list[dict] = [{"role": m.role, "content": m.content} for m in messages]
    tools = [{"name": t["name"], "description": t["description"], "input_schema": t["inputSchema"]} for t in _tool_list()] if ctx is not None else None
    empty = 0
    for _ in range(STEPS):
        if _is_stopped(ctx):
            return STOPPED
        kw = {"model": model, "max_tokens": 4000, "system": system, "messages": msgs}
        if tools:
            kw["tools"] = tools
        response = await _ask_service(lambda: client.messages.create(**kw), _patience("claude"), ctx)       # noqa: B023
        uses = [b for b in response.content if getattr(b, "type", "") == "tool_use"]
        said = "".join(getattr(b, "text", "") for b in response.content if getattr(b, "type", "") == "text")
        if not uses and not said.strip():
            if empty < 2:
                empty += 1
                msgs.append({"role": "user", "content": NUDGE})
                continue
            return _nothing_said(ctx)
        if not uses or ctx is None:
            return said
        msgs.append({"role": "assistant", "content": [b.model_dump() for b in response.content]})
        results = []
        for u in uses:
            if u.name == "ask_user":
                continue
            results.append({"type": "tool_result", "tool_use_id": u.id, "content": await _run_tool(u.name, dict(u.input or {}), ctx)})
        ask = next((u for u in uses if u.name == "ask_user"), None)
        if ask:
            return _asked(said, dict(ask.input or {}), ctx)
        msgs.append({"role": "user", "content": results})
    return MANY_STEPS


async def _openai_chat(api_key: str, model: str, messages: list[Message], system: str, base_url: str | None = None,
                       ctx: dict | None = None, short: bool = False, effort: str | None = None, wait: float = 600) -> str:
    import json
    from openai import AsyncOpenAI
    # a service with small limits per minute asks to wait and try again: the client does that by itself
    client = AsyncOpenAI(api_key=api_key, base_url=base_url, max_retries=5 if short else 2, timeout=wait)
    msgs: list[dict] = [{"role": "system", "content": system}]
    msgs.extend({"role": m.role, "content": m.content} for m in (messages[-8:] if short else messages))
    every = _tool_list() if ctx is not None else []
    shown = ai_providers.start_tools(every) if short else every
    # a service with small limits counts the longest possible answer as used
    again, empty, limit, longest = 0, 0, "max_tokens", 1500 if short else 4000
    for _ in range(STEPS):
        if _is_stopped(ctx):
            return STOPPED
        kw = {"model": model, limit: longest, "messages": msgs}
        if shown:
            kw["tools"] = [{"type": "function", "function": {"name": t["name"], "description": t["description"], "parameters": t["inputSchema"]}}
                           for t in shown]
        if effort:
            kw["reasoning_effort"] = effort
        try:
            response = await _ask_service(lambda: client.chat.completions.create(**kw), wait, ctx)      # noqa: B023
        except Exception as e:  # noqa: BLE001
            if effort and getattr(e, "status_code", 0) == 400 and any(w in _whole_error(e).lower() for w in ("reasoning", "thinking")):
                effort = None              # this model has no such setting
                continue
            if limit == "max_tokens" and "max_completion_tokens" in _whole_error(e):
                limit = "max_completion_tokens"      # newer models of OpenAI want this name
                continue
            # Groq refuses an answer in which the model wrote a tool call wrongly: the next try is usually right
            if "tool_use_failed" not in _whole_error(e) or again >= 2:
                raise
            again += 1
            continue
        msg = response.choices[0].message
        calls = getattr(msg, "tool_calls", None) or []
        said = (msg.content or "").strip()
        if response.choices[0].finish_reason == "length" and longest < 6000 and (calls or not said):
            longest *= 2                   # thinking used up the space: the answer or the tool call was cut off
            continue
        if not calls and not said:
            if empty < 2:
                empty += 1
                msgs.append({"role": "user", "content": NUDGE})
                continue
            return _nothing_said(ctx)
        if not calls or ctx is None:
            return msg.content or ""
        # the assistant turn goes back exactly as it came, extra fields included: Gemini 3 attaches a "thought
        # signature" to every tool call (extra_content.google.thought_signature) and answers 400 Bad Request when
        # it is missing in the next request
        turn = msg.model_dump(exclude_none=True)
        turn["role"] = "assistant"
        msgs.append(turn)
        ask = None
        for c in calls:
            try:
                args = json.loads(c.function.arguments or "{}")
            except ValueError:
                args = {}
            if not isinstance(args, dict):
                args = {}
            if c.function.name == "ask_user":
                ask = args
                continue
            if c.function.name == "more_tools":
                shown, answer = ai_providers.add_topic(shown, every, str(args.get("topic", "")))
            else:
                answer = await _run_tool(c.function.name, args, ctx)
                if short and len(answer) > 2500:
                    answer = answer[:2500] + " … (shortened)"
            msgs.append({"role": "tool", "tool_call_id": c.id, "content": answer})
        if ask is not None:
            return _asked(msg.content or "", ask, ctx)
    return MANY_STEPS


@router.post("/generate-chords")
async def generate_chords(req: dict):
    """Generate chord progressions using music theory rules."""
    key = req.get("key", "C")
    mode = req.get("mode", "major")
    bars = req.get("bars", 4)
    style = req.get("style", "pop")

    PROGRESSIONS = {
        "pop": ["I", "V", "vi", "IV"],
        "jazz": ["IIm7", "V7", "Imaj7", "VIm7"],
        "blues": ["I7", "I7", "I7", "I7", "IV7", "IV7", "I7", "I7", "V7", "IV7", "I7", "V7"],
        "classical": ["I", "IV", "V", "I"],
    }

    prog = PROGRESSIONS.get(style, PROGRESSIONS["pop"])
    chords = (prog * ((bars // len(prog)) + 1))[:bars]
    return {"chords": chords, "notes": []}


@router.post("/generate-lyrics")
async def generate_lyrics(req: dict):
    return {"lyrics": "Lyrics generation requires an AI API key. Set it in Settings → AI."}
