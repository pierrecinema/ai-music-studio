"""The AI services of the assistant: short tool list for small limits, wrong tool calls, limits, checking a key."""
import asyncio
import json
import os
import re
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from services import ai_providers as P  # noqa: E402

SRC = os.path.join(os.path.dirname(__file__), "..", "..", "desktop", "src", "renderer", "src")


def _tools():
    from api.routes import ai_chat
    from api.routes.mcp_server import APP_TOOLS, MCP_TOOLS
    return [ai_chat.GENERATE_TOOL, P.ASK_TOOL] + [t for t in MCP_TOOLS if t["name"] in ai_chat.CHAT_TOOL_NAMES] + APP_TOOLS


def test_every_tool_can_be_reached_from_the_short_list():
    names = {t["name"] for t in _tools()}
    listed = set(P.CORE) | {n for g in P.GROUPS.values() for n in g} | {"ask_user"}
    assert listed == names


def test_short_list_is_small_and_grows_by_topic():
    tools = _tools()
    short = P.start_tools(tools)
    assert len(json.dumps(short)) < 0.3 * len(json.dumps(tools))
    more, answer = P.add_topic(short, tools, "effects_and_automation")
    assert "app_set_automation" in {t["name"] for t in more} and "app_set_automation" in answer
    again, _ = P.add_topic(more, tools, "effects_and_automation")
    assert len(again) == len(more)                       # no tool twice: a service refuses that
    same, answer = P.add_topic(short, tools, "nonsense")
    assert same == short and "Topics:" in answer


def test_the_app_knows_the_same_services():
    ts = open(os.path.join(SRC, "lib", "aiProviders.ts"), encoding="utf-8").read()
    ids = set(re.findall(r"^  \{ id: '([a-z]+)'", ts, re.M))
    assert ids == set(P.PROVIDERS) | {"claude", "openai", "ollama", "local", "custom"}


class _Service(BaseHTTPRequestHandler):
    script: list = []
    seen: list = []

    def log_message(self, *_a):
        pass

    def _send(self, code, body, headers=()):
        raw = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("content-type", "application/json")
        for k, v in headers:
            self.send_header(k, v)
        self.send_header("content-length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):  # noqa: N802
        if self.headers.get("authorization") != "Bearer good":
            return self._send(401, {"error": {"message": "Invalid API Key"}})
        self._send(200, {"object": "list", "data": [{"id": "models/b", "object": "model"}, {"id": "a", "object": "model"}]})

    def do_POST(self):  # noqa: N802
        body = json.loads(self.rfile.read(int(self.headers["content-length"])))
        type(self).seen.append(body)
        code, answer = type(self).script.pop(0)
        self._send(code, answer, [("retry-after-ms", "10")])


def _say(text=None, calls=()):
    msg = {"role": "assistant", "content": text}
    if calls:
        msg["tool_calls"] = [{"id": f"c{i}", "type": "function", "function": {"name": n, "arguments": json.dumps(a)}} for i, (n, a) in enumerate(calls)]
    return 200, {"id": "x", "object": "chat.completion", "created": 1, "model": "m", "choices": [{"index": 0, "finish_reason": "stop", "message": msg}]}


@pytest.fixture()
def service(monkeypatch):
    pytest.importorskip("openai")
    from api.routes import ai_chat
    srv = HTTPServer(("127.0.0.1", 0), _Service)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    _Service.script, _Service.seen = [], []
    monkeypatch.setitem(P.PROVIDERS, "groq", {"url": f"http://127.0.0.1:{srv.server_port}/v1", "short": True})
    monkeypatch.setattr(ai_chat, "_tool_list", _tools)
    ran = []

    async def run(name, args, ctx):
        ctx["ran"] += 1
        ran.append((name, args))
        return "x" * 6000
    monkeypatch.setattr(ai_chat, "_run_tool", run)
    yield ai_chat, _Service, ran
    srv.shutdown()


def _ask(ai_chat, **kw):
    req = ai_chat.ChatRequest(**{"provider": "groq", "apiKey": "good", "model": "m", "messages": [{"role": "user", "content": "hi"}], **kw})
    return asyncio.run(ai_chat.chat(req))


def test_fetches_more_tools_and_uses_them(service):
    ai_chat, S, ran = service
    S.script = [_say(calls=[("more_tools", {"topic": "effects_and_automation"})]),
                (400, {"error": {"message": "Failed to call a function", "code": "tool_use_failed"}}),   # Groq does this
                _say(calls=[("app_set_automation", {"track": "Bass"})]), _say("Done, the filter opens now.")]
    assert _ask(ai_chat)["reply"] == "Done, the filter opens now."
    assert ran == [("app_set_automation", {"track": "Bass"})]
    first, last = ({t["function"]["name"] for t in b["tools"]} for b in (S.seen[0], S.seen[-1]))
    assert "app_set_automation" not in first and "app_set_automation" in last
    assert len(S.seen[-1]["messages"][-1]["content"]) < 2600


def test_waits_when_the_service_asks_for_it_and_says_so_when_it_does_not_help(service):
    ai_chat, S, _ran = service
    busy = (429, {"error": {"message": "Rate limit reached for tokens per minute"}})
    S.script = [busy, busy, _say("Hello")]
    assert _ask(ai_chat)["reply"] == "Hello"
    S.script = [busy] * 6
    with pytest.raises(Exception) as e:
        _ask(ai_chat)
    assert e.value.detail.startswith(ai_chat.LIMIT_REACHED) and "tokens per minute" in e.value.detail


def test_a_model_without_tools_still_answers(service):
    ai_chat, S, _ran = service
    S.script = [(404, {"error": {"message": "No endpoints found that support tool use"}}), _say("A minor, F, C, G")]
    assert _ask(ai_chat)["reply"] == "A minor, F, C, G"
    assert "tools" not in S.seen[-1]


@pytest.mark.parametrize("provider", ["groq", "openai"])
def test_asks_back_with_choices(service, monkeypatch, provider):
    ai_chat, S, ran = service
    monkeypatch.setattr(ai_chat, "_address", lambda p, key, base: (key, P.PROVIDERS["groq"]["url"]))
    S.script = [_say(calls=[("app_get_project", {}), ("ask_user", {"question": "Which genre?", "choices": ["House", " ", "Rock"]})])]
    r = _ask(ai_chat, provider=provider)
    assert r["reply"] == "Which genre?" and r["choices"] == ["House", "Rock"]
    assert ran == [("app_get_project", {})] and not S.script        # the other tool ran, then it waits for the user
    S.script = [_say("I can do that.", calls=[("ask_user", {"question": "How fast?"})])]
    r = _ask(ai_chat, provider=provider)
    assert r["reply"] == "I can do that.\n\nHow fast?" and r["choices"] == []


def test_stop_ends_the_work(service, monkeypatch):
    ai_chat, S, ran = service

    async def run(name, args, ctx):
        ran.append(name)
        await ai_chat.stop({"id": ctx["id"]})                       # the user presses Stop while this tool works
        return "ok"
    monkeypatch.setattr(ai_chat, "_run_tool", run)
    S.script = [_say(calls=[("app_get_project", {})]), _say("never asked")]
    assert _ask(ai_chat, id="q1")["reply"] == ai_chat.STOPPED
    assert ran == ["app_get_project"] and len(S.script) == 1 and not ai_chat._stopped


def test_gemini_thinks_briefly_and_a_model_without_that_setting_still_answers(service, monkeypatch):
    ai_chat, S, _ran = service
    assert P.effort("gemini") == "low" and P.effort("groq") is None
    monkeypatch.setattr(ai_chat, "_address", lambda p, key, base: (key, P.PROVIDERS["groq"]["url"]))
    S.script = [_say("Hello")]
    assert _ask(ai_chat, provider="gemini")["reply"] == "Hello" and S.seen[-1]["reasoning_effort"] == "low"
    S.script = [(400, {"error": {"message": "Thinking level is not supported for this model"}}), _say("Hello")]
    assert _ask(ai_chat, provider="gemini")["reply"] == "Hello" and "reasoning_effort" not in S.seen[-1]
    S.script = [_say("Hello")]
    assert _ask(ai_chat)["reply"] == "Hello" and "reasoning_effort" not in S.seen[-1]


def test_a_model_that_hangs_is_given_up_with_a_clear_message(service, monkeypatch):
    ai_chat, S, _ran = service
    monkeypatch.setattr(ai_chat, "_patience", lambda p: 0.3)

    async def hang(*_a, **_kw):
        await asyncio.sleep(30)
    from openai.resources.chat import completions
    monkeypatch.setattr(completions.AsyncCompletions, "create", hang)
    with pytest.raises(Exception) as e:
        _ask(ai_chat)
    assert e.value.detail == ai_chat.NO_ANSWER


def test_the_check_asks_the_chosen_model(service):
    ai_chat, S, _ran = service
    check = lambda model: asyncio.run(ai_chat.models(ai_chat.ModelsRequest(provider="groq", apiKey="good", model=model)))  # noqa: E731
    S.script = [_say("OK")]
    r = check("a")
    assert r["models"] == ["a", "b"] and r["answer"]["ok"] and r["answer"]["seconds"] >= 0 and "tools" not in S.seen[-1]
    S.script = [(404, {"error": {"message": "Function not found for account"}})]
    r = check("a")
    assert not r["answer"]["ok"] and "Function not found" in r["answer"]["error"]
    assert check("not there") == {"models": ["a", "b"]}


def test_newer_models_want_another_name_for_the_length(service):
    ai_chat, S, _ran = service
    S.script = [(400, {"error": {"message": "Unsupported parameter: 'max_tokens'. Use 'max_completion_tokens' instead."}}), _say("Hello")]
    assert _ask(ai_chat)["reply"] == "Hello" and "max_completion_tokens" in S.seen[-1] and "max_tokens" not in S.seen[-1]


def test_key_check(service):
    ai_chat, _S, _ran = service
    ask = lambda **kw: asyncio.run(ai_chat.models(ai_chat.ModelsRequest(**{"provider": "groq", "apiKey": "good", **kw})))  # noqa: E731
    assert ask() == {"models": ["a", "b"]}
    with pytest.raises(Exception) as e:
        ask(apiKey="bad")
    assert e.value.status_code == 400 and "Invalid API Key" in e.value.detail
    base = P.PROVIDERS["groq"]["url"]
    assert ask(provider="custom", baseUrl=base + "/chat/completions") == {"models": ["a", "b"]}
    for wrong in ("", "groq.com"):
        with pytest.raises(Exception) as e:
            ask(provider="custom", baseUrl=wrong)
        assert e.value.status_code == 400
    with pytest.raises(Exception) as e:
        ask(provider="nobody")
    assert "Unknown" in e.value.detail
