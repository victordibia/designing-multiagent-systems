"""Tools on reasoning models, and failed model calls reported as errors."""

from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from picoagents import Agent
from picoagents.llm import AzureOpenAIChatCompletionClient, OpenAIChatCompletionClient
from picoagents.llm._base import BaseChatCompletionError
from picoagents.messages import UserMessage
from picoagents.types import ErrorEvent

TOOLS = [{"type": "function", "function": {"name": "f", "parameters": {"type": "object"}}}]
ASK = [UserMessage(content="hi", source="user")]


def openai_client(model="gpt-6-luna"):
    return OpenAIChatCompletionClient(model=model, api_key="test")


def azure_client(**kwargs):
    return AzureOpenAIChatCompletionClient(
        azure_endpoint="https://test.openai.azure.com", api_key="test", **kwargs
    )


async def sent(client, stream, **kwargs):
    """The parameters the client would send to the API."""
    create = AsyncMock(side_effect=RuntimeError("captured"))
    client.client = SimpleNamespace(
        chat=SimpleNamespace(completions=SimpleNamespace(create=create))
    )
    with pytest.raises(BaseChatCompletionError):
        if stream:
            async for _ in client.create_stream(ASK, **kwargs):
                pass
        else:
            await client.create(ASK, **kwargs)
    return create.call_args.kwargs


@pytest.mark.parametrize("stream", [False, True])
@pytest.mark.parametrize(
    "client, expected",
    [
        (lambda: openai_client(), "none"),
        (lambda: openai_client("gpt-4.1-mini"), None),
        (lambda: openai_client("gpt-5.6-luna"), None),
        (lambda: azure_client(), "none"),
        (lambda: azure_client(azure_deployment="gpt-6-luna", model="gpt-4.1-mini"), "none"),
        (lambda: azure_client(azure_deployment="prod", model="gpt-6-luna"), "none"),
        (lambda: azure_client(azure_deployment="prod"), None),
        (lambda: azure_client(azure_deployment="gpt-4.1-mini"), None),
    ],
)
async def test_tools_turn_reasoning_off_only_where_required(client, expected, stream):
    assert (await sent(client(), stream, tools=TOOLS)).get("reasoning_effort") == expected


async def test_reasoning_is_untouched_without_tools_or_when_set():
    assert "reasoning_effort" not in await sent(openai_client(), False)
    params = await sent(openai_client(), False, tools=TOOLS, reasoning_effort="low")
    assert params["reasoning_effort"] == "low"


async def test_failed_model_call_is_reported_as_an_error():
    client = openai_client()
    client.create = AsyncMock(side_effect=BaseChatCompletionError("refused by the API"))
    agent = Agent(name="a", description="d", instructions="i", model_client=client)

    response = await agent.run("hi")
    assert response.finish_reason == "error"
    assert "refused by the API" in response.messages[-1].content

    items = [item async for item in agent.run_stream("hi", verbose=True)]
    assert any(isinstance(item, ErrorEvent) for item in items)
    assert items[-1].finish_reason == "error"


@pytest.mark.parametrize("make_client", [openai_client, azure_client])
async def test_streaming_reads_to_the_end_before_reporting_completion(make_client):
    read_to_end = False

    async def stream():
        nonlocal read_to_end
        delta = SimpleNamespace(content="hi", tool_calls=None)
        choice = SimpleNamespace(delta=delta, finish_reason="stop")
        yield SimpleNamespace(usage=None, choices=[choice])
        usage = SimpleNamespace(prompt_tokens=3, completion_tokens=2)
        yield SimpleNamespace(usage=usage, choices=[])
        read_to_end = True

    client = make_client()
    create = AsyncMock(return_value=stream())
    client.client = SimpleNamespace(
        chat=SimpleNamespace(completions=SimpleNamespace(create=create))
    )
    async for chunk in client.create_stream(ASK):
        if chunk.is_complete:
            break  # the agent stops here too

    assert read_to_end
    assert (chunk.usage.tokens_input, chunk.usage.tokens_output) == (3, 2)
