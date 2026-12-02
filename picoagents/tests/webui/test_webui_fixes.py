"""Regression tests for the WebUI fixes made in the 2026-12 test pass."""

from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel

from picoagents.eval._config import AgentConfig
from picoagents.store._converters import _aware
from picoagents.webui import _entity_id
from picoagents.webui._registry import EntityRegistry
from picoagents.webui._server import PicoAgentsWebUIServer
from picoagents.workflow import (
    Context,
    FunctionStep,
    StepMetadata,
    Workflow,
    WorkflowMetadata,
)


class NumberInput(BaseModel):
    value: int


class NumberOutput(BaseModel):
    result: int


async def _double(data: NumberInput, context: Context) -> NumberOutput:
    return NumberOutput(result=data.value * 2)


async def _double_again(data: NumberOutput, context: Context) -> NumberOutput:
    return NumberOutput(result=data.result * 2)


def _workflow() -> Workflow:
    double = FunctionStep(
        step_id="double",
        metadata=StepMetadata(name="Double"),
        input_type=NumberInput,
        output_type=NumberOutput,
        func=_double,
    )
    again = FunctionStep(
        step_id="again",
        metadata=StepMetadata(name="Again"),
        input_type=NumberOutput,
        output_type=NumberOutput,
        func=_double_again,
    )
    return Workflow(metadata=WorkflowMetadata(name="Sequential Example")).chain(double, again)


class TestServeEntityIds:
    def test_workflow_named_from_metadata(self):
        assert _entity_id(_workflow(), 4, set()) == "Sequential_Example"

    def test_name_attribute_wins(self):
        class Named:
            name = "weather_assistant"

        assert _entity_id(Named(), 0, set()) == "weather_assistant"

    def test_duplicates_get_a_suffix(self):
        class Named:
            name = "agent"

        used = {"agent"}
        assert _entity_id(Named(), 1, used) == "agent_2"
        used.add("agent_2")
        assert _entity_id(Named(), 2, used) == "agent_3"

    def test_fallback_to_index(self):
        assert _entity_id(object(), 7, set()) == "entity_7"


class TestInMemoryWorkflowInfo:
    def test_input_schema_inferred_from_start_step(self):
        registry = EntityRegistry(None)
        registry.register_entity("wf", _workflow())
        info = registry.get_entity_info("wf")
        assert info is not None and info.type == "workflow"
        assert info.start_step == "double"
        assert info.input_schema is not None
        assert "value" in info.input_schema["properties"]
        assert info.input_schema["required"] == ["value"]


class TestStoreTimestamps:
    def test_naive_local_is_converted_not_relabelled(self):
        local = datetime.now()
        converted = _aware(local)
        assert converted.tzinfo is timezone.utc
        # Same instant: converting back to local time gives the original value.
        assert converted.astimezone().replace(tzinfo=None) == local

    def test_aware_values_pass_through(self):
        aware = datetime(2026, 12, 1, 12, 0, tzinfo=timezone.utc)
        assert _aware(aware) == aware


class TestAgentConfigAliases:
    def test_agent_style_keys_are_accepted(self):
        cfg = AgentConfig.from_dict(
            {"model": "gpt-4.1-mini", "instructions": "Answer briefly.", "model_provider": "azure"}
        )
        assert cfg.name == "target"
        assert cfg.model_name == "gpt-4.1-mini"
        assert cfg.system_prompt == "Answer briefly."
        assert cfg.model_provider == "azure"

    def test_canonical_keys_still_win(self):
        cfg = AgentConfig.from_dict(
            {"name": "x", "model_name": "a", "model": "b", "system_prompt": "s", "instructions": "i"}
        )
        assert (cfg.model_name, cfg.system_prompt) == ("a", "s")


@pytest.fixture
def live_client():
    server = PicoAgentsWebUIServer(entities_dir=None)
    if server._store is None:
        pytest.skip("picoagents[persist] not installed")
    with TestClient(server.create_app()) as client:
        yield client


class TestBuiltinDatasetsEndpoint:
    def test_returns_objects_the_import_panel_needs(self, live_client):
        rows = live_client.get("/api/eval/builtin-datasets").json()
        assert rows, "bundled datasets should be listed"
        names = {r["name"] for r in rows}
        assert {"quick_v1", "coding_v1"} <= names
        for row in rows:
            assert set(row) >= {"name", "description", "task_count", "categories"}
            assert row["task_count"] > 0
