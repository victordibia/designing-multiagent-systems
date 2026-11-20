"""Regression tests for the 0.6.0 fixes: price lookup, OTel usage fields,
timezone-aware store timestamps, and empty assistant turns for Anthropic."""

from datetime import timezone

import pytest

from picoagents.llm._openai_pricing import estimate_cost, lookup_pricing
from picoagents._otel import _usage_count
from picoagents.messages import AssistantMessage, SystemMessage, UserMessage
from picoagents.types import Usage


def test_gpt41_mini_is_not_billed_at_gpt4_rates():
    # 1,511,119 input + 184,265 output tokens: the chapter 14 run.
    cost = estimate_cost(1_511_119, 184_265, "gpt-4.1-mini")
    assert cost == pytest.approx(0.40 * 1.511119 + 1.60 * 0.184265, rel=1e-6)
    assert cost < 1.0  # the substring bug produced $56.39


def test_longest_prefix_wins_and_date_suffix_is_ignored():
    assert lookup_pricing("gpt-4.1-mini-2025-04-14") is lookup_pricing("gpt-4.1-mini")
    assert lookup_pricing("gpt-4o-mini")["input"] < lookup_pricing("gpt-4o")["input"]
    assert lookup_pricing("gpt-6-luna")["output"] == pytest.approx(0.50 / 1_000_000)


def test_azure_falls_back_to_deployment_name_then_unknown_is_zero():
    assert lookup_pricing("my-custom-model", "gpt-6-luna") is lookup_pricing("gpt-6-luna")
    assert estimate_cost(100, 100, "totally-unknown") == 0.0


def test_usage_count_reads_picoagents_usage_first():
    usage = Usage(duration_ms=1, llm_calls=1, tokens_input=12, tokens_output=3, cost_estimate=0.0)
    assert _usage_count(usage, "tokens_input", "prompt_tokens") == 12
    assert _usage_count(usage, "tokens_output", "completion_tokens") == 3

    class Provider:
        prompt_tokens = 7
        completion_tokens = 2

    assert _usage_count(Provider(), "tokens_input", "prompt_tokens") == 7
    assert _usage_count(object(), "tokens_input", "prompt_tokens") is None


def test_store_timestamps_are_timezone_aware():
    sqlmodel = pytest.importorskip("sqlmodel")
    from picoagents.store._models import DBRun

    run = DBRun(id="r1", run_type="agent", agent_name="n", model="m")
    assert run.created_at.tzinfo is not None
    assert run.created_at.utcoffset() == timezone.utc.utcoffset(None)


def test_anthropic_converter_drops_empty_assistant_turn():
    pytest.importorskip("anthropic")
    from picoagents.llm import AnthropicChatCompletionClient

    client = AnthropicChatCompletionClient(model="claude-sonnet-5-5", api_key="test")
    messages = [
        SystemMessage(content="sys", source="system"),
        UserMessage(content="hi", source="user"),
        AssistantMessage(content="", source="llm"),
        UserMessage(content="again", source="user"),
    ]
    api_messages = client._convert_messages_to_anthropic_format(messages)
    assert all(m["content"] for m in api_messages), api_messages
    assert [m["role"] for m in api_messages] == ["system", "user", "user"]
