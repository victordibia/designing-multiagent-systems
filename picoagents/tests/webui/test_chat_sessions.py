"""Conversations in the WebUI: what the server keeps after each kind of run."""

import asyncio
import json
from typing import Any, AsyncGenerator, List, Optional

import pytest
from fastapi.testclient import TestClient

from picoagents import Agent
from picoagents.llm._base import BaseChatCompletionClient
from picoagents.messages import (
    AssistantMessage,
    ToolCallRequest,
    ToolMessage,
    UserMessage,
)
from picoagents.orchestration import RoundRobinOrchestrator
from picoagents.termination import MaxMessageTermination
from picoagents.tools import ApprovalMode, tool
from picoagents.types import ChatCompletionChunk, ChatCompletionResult, Usage
from picoagents.webui._execution import ExecutionEngine
from picoagents.webui._server import PicoAgentsWebUIServer
from picoagents.webui._session_store import FileSessionStore
from picoagents.webui._sessions import SessionManager


class EchoClient(BaseChatCompletionClient):
    """Replies with a fixed text, one word at a time, and records its input."""

    def __init__(self, reply: str = "one two three", tools_first: int = 0) -> None:
        super().__init__(model="echo")
        self.reply = reply
        self.tools_first = tools_first
        self.seen: List[List[Any]] = []

    def _usage(self) -> Usage:
        return Usage(duration_ms=1, llm_calls=1, tokens_input=1, tokens_output=1)

    async def create(self, messages: Any, **kwargs: Any) -> ChatCompletionResult:
        self.seen.append(list(messages))
        calls: Optional[List[ToolCallRequest]] = None
        if self.tools_first and not isinstance(messages[-1], ToolMessage):
            calls = [
                ToolCallRequest(tool_name="erase", parameters={"n": i}, call_id=f"c{i}")
                for i in range(self.tools_first)
            ]
        return ChatCompletionResult(
            message=AssistantMessage(
                content="" if calls else self.reply, source="llm", tool_calls=calls
            ),
            usage=self._usage(),
            model=self.model,
            finish_reason="tool_calls" if calls else "stop",
        )

    async def create_stream(
        self, messages: Any, **kwargs: Any
    ) -> AsyncGenerator[ChatCompletionChunk, None]:
        self.seen.append(list(messages))
        for word in self.reply.split():
            await asyncio.sleep(0)
            yield ChatCompletionChunk(content=word + " ", is_complete=False)
        yield ChatCompletionChunk(content="", is_complete=True, usage=self._usage())

    def _to_config(self) -> Any:
        raise NotImplementedError

    @classmethod
    def _from_config(cls, config: Any) -> Any:
        raise NotImplementedError


@tool(approval_mode=ApprovalMode.ALWAYS)
def erase(n: int) -> str:
    """Erase item n."""
    return f"erased {n}"


def _agent(client: EchoClient, name: str = "helper", **kwargs: Any) -> Agent:
    return Agent(
        name=name, description="Test agent", instructions="Help.", model_client=client, **kwargs
    )


def _user(text: str) -> UserMessage:
    return UserMessage(content=text, source="user")


async def _drain(stream: AsyncGenerator[str, None]) -> List[dict]:
    return [json.loads(line[len("data: ") :])["event"] async for line in stream]


class StallingClient(EchoClient):
    """Streams two words, then waits for a reply that does not come."""

    async def create_stream(
        self, messages: Any, **kwargs: Any
    ) -> AsyncGenerator[ChatCompletionChunk, None]:
        for word in ("one ", "two "):
            yield ChatCompletionChunk(content=word, is_complete=False)
        await asyncio.sleep(60)

    async def create(self, messages: Any, **kwargs: Any) -> ChatCompletionResult:
        await asyncio.sleep(60)
        raise AssertionError("the request should have been cancelled")


async def _stop_when(stream: AsyncGenerator[str, None], text: str) -> None:
    """Cancel the request once `text` was sent, as the server does on a disconnect."""
    sent = asyncio.Event()

    async def respond() -> None:
        async for line in stream:
            if text in line:
                sent.set()

    request = asyncio.create_task(respond())
    await asyncio.wait_for(sent.wait(), 5)
    await asyncio.sleep(0.05)
    request.cancel()
    with pytest.raises(asyncio.CancelledError):
        await request


@pytest.mark.asyncio
async def test_stopped_reply_is_kept() -> None:
    manager = SessionManager()
    await _stop_when(
        ExecutionEngine(manager).execute_agent_stream(
            _agent(StallingClient()), [_user("count")], session_id="s"
        ),
        '"content":"two ',
    )

    context = await manager.get("s")
    assert context is not None
    assert [m.content for m in context.messages] == ["count", "one two "]
    assert context.metadata["last_run"]["finish_reason"] == "cancelled"


@pytest.mark.asyncio
async def test_stopped_orchestrator_keeps_only_the_replies() -> None:
    manager = SessionManager()
    team = RoundRobinOrchestrator(
        agents=[_agent(EchoClient("draft"), "writer"), _agent(StallingClient(), "critic")],
        termination=MaxMessageTermination(max_messages=5),
    )
    await _stop_when(
        ExecutionEngine(manager).execute_orchestrator_stream(
            team, [_user("write")], session_id="s"
        ),
        '"executing_agent":"critic"',
    )

    context = await manager.get("s")
    assert context is not None
    assert [m.content for m in context.messages] == ["write", "draft"]
    assert context.metadata["last_run"]["finish_reason"] == "cancelled"


@pytest.mark.asyncio
async def test_message_instead_of_approval_answers_the_open_calls() -> None:
    """A tool call without a result makes the model API refuse the next request."""
    manager = SessionManager()
    engine = ExecutionEngine(manager)
    client = EchoClient(tools_first=2)
    agent = _agent(client, tools=[erase])
    await _drain(
        engine.execute_agent_stream(
            agent, [_user("erase")], session_id="s", stream_tokens=False
        )
    )
    context = await manager.get("s")
    assert context is not None
    assert len(context.pending_approval_requests) == 2

    client.tools_first = 0
    await _drain(
        engine.execute_agent_stream(
            agent, [_user("never mind")], session_id="s", stream_tokens=False
        )
    )
    results = [m for m in context.messages if isinstance(m, ToolMessage)]
    assert [(m.tool_call_id, m.success) for m in results] == [("c0", False), ("c1", False)]
    assert context.pending_approval_requests == []
    assert context.messages[-1].content == "one two three"


@pytest.mark.asyncio
async def test_orchestrator_conversation_is_kept_and_continued() -> None:
    manager = SessionManager()
    engine = ExecutionEngine(manager)
    client = EchoClient("first draft")
    team = RoundRobinOrchestrator(
        agents=[_agent(client, "writer"), _agent(client, "critic")],
        termination=MaxMessageTermination(3),
    )

    for text in ("write", "shorter"):
        await _drain(
            engine.execute_orchestrator_stream(team, [_user(text)], session_id="s")
        )

    context = await manager.get("s")
    assert context is not None
    sources = [m.source for m in context.messages]
    assert sources[:3] == ["user", "writer", "critic"]
    assert sources[3:5] == ["user", "writer"]
    assert "first draft" in str(client.seen[2][-1].content)
    assert "Maximum messages" in context.metadata["last_run"]["detail"]


def test_session_endpoint_returns_open_approvals_and_title() -> None:
    server = PicoAgentsWebUIServer()
    server.registry.register_entity(
        "helper", _agent(EchoClient(tools_first=1), tools=[erase])
    )
    client = TestClient(server.create_app())
    run = {
        "messages": [{"role": "user", "content": "Erase it\nnow", "source": "user"}],
        "session_id": "s",
        "stream_tokens": False,
    }
    assert client.post("/api/entities/helper/run/stream", json=run).status_code == 200

    body = client.get("/api/sessions/s/messages").json()
    assert [a["tool_call_id"] for a in body["pending_approvals"]] == ["c0"]
    assert body["last_run"]["finish_reason"] == "approval_needed"
    (session,) = client.get("/api/sessions").json()
    assert session["title"] == "Erase it"


def test_run_without_messages_is_a_400() -> None:
    server = PicoAgentsWebUIServer()
    server.registry.register_entity("helper", _agent(EchoClient()))
    client = TestClient(server.create_app())
    response = client.post("/api/entities/helper/run/stream", json={"messages": []})
    assert response.status_code == 400


@pytest.mark.asyncio
async def test_file_store_lists_sessions_it_loaded(tmp_path: Any) -> None:
    manager = SessionManager(FileSessionStore(str(tmp_path)))
    context = await manager.get_or_create("s", "helper")
    await manager.update("s", context)
    (session,) = await manager.list()
    assert session["id"] == "s"


@pytest.mark.parametrize(
    "headers, status",
    [
        ({}, 200),
        ({"Origin": "http://localhost:5173"}, 200),
        ({"Origin": "http://testserver"}, 200),
        ({"Origin": "https://demo.example", "Sec-Fetch-Site": "same-origin"}, 200),
        ({"Origin": "https://other.example"}, 403),
        ({"Origin": "null"}, 403),
        ({"Origin": "https://localhost.other.example"}, 403),
    ],
)
def test_api_accepts_calls_from_this_machine_only(headers: dict, status: int) -> None:
    client = TestClient(PicoAgentsWebUIServer().create_app())
    response = client.get("/api/health", headers=headers)
    assert response.status_code == status
    if status == 403:
        assert "access-control-allow-origin" not in response.headers


def test_cors_origins_adds_a_site() -> None:
    server = PicoAgentsWebUIServer(cors_origins=["https://app.example"])
    client = TestClient(server.create_app())
    response = client.get("/api/health", headers={"Origin": "https://app.example"})
    assert response.headers["access-control-allow-origin"] == "https://app.example"
