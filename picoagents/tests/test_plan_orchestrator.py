"""PlanBasedOrchestrator keeps history linear and stops when its plan is done."""

from types import SimpleNamespace

from picoagents import Agent
from picoagents.llm import BaseChatCompletionClient
from picoagents.messages import AssistantMessage
from picoagents.orchestration import PlanBasedOrchestrator
from picoagents.orchestration._plan import (
    ExecutionPlan,
    PlanStep,
    StepProgressEvaluation,
)
from picoagents.termination import MaxMessageTermination
from picoagents.types import ChatCompletionResult, Usage


class ScriptedClient(BaseChatCompletionClient):
    """Plans `steps` steps, answers with numbered output, and grades from `verdicts`."""

    def __init__(self, steps, verdicts=()):
        super().__init__("fake")
        self.steps, self.verdicts = steps, list(verdicts)
        self.agent_prompts, self.graded = [], []

    async def create(self, messages, tools=None, output_format=None, **kwargs):
        structured, text = None, "{}"
        if output_format is ExecutionPlan:
            structured = ExecutionPlan(
                steps=[
                    PlanStep(task=f"task {i}", agent_name="worker", reasoning="r")
                    for i in range(self.steps)
                ]
            )
        elif output_format is StepProgressEvaluation:
            self.graded.append(messages[-1].content)
            done = self.verdicts.pop(0) if self.verdicts else True
            structured = StepProgressEvaluation(
                step_completed=done,
                failure_reason="too short",
                confidence_score=1.0,
                suggested_improvements=["add sources"],
            )
        else:
            self.agent_prompts.append(list(messages))
            text = f"output {len(self.agent_prompts)}"
        return ChatCompletionResult(
            message=AssistantMessage(content=text, source="fake"),
            usage=Usage(duration_ms=1),
            model="fake",
            finish_reason="stop",
            structured_output=structured,
        )

    async def create_stream(self, *args, **kwargs):
        raise NotImplementedError
        yield

    def _to_config(self):
        return SimpleNamespace()

    @classmethod
    def _from_config(cls, config):
        return cls(1)


async def run(client, **kwargs):
    agent = Agent(name="worker", description="d", instructions="i", model_client=client)
    orchestrator = PlanBasedOrchestrator(
        agents=[agent],
        termination=MaxMessageTermination(max_messages=100),
        model_client=client,
        max_iterations=20,
        **kwargs,
    )
    return await orchestrator.run("write a guide")


async def test_stops_when_the_plan_is_finished():
    client = ScriptedClient(steps=3)
    response = await run(client)

    assert len(client.agent_prompts) == 3
    assert response.stop_message.content == "All plan steps processed"


async def test_history_is_not_duplicated():
    client = ScriptedClient(steps=4)
    response = await run(client)

    outputs = [m.content for m in response.messages if m.content.startswith("output")]
    assert outputs == ["output 1", "output 2", "output 3", "output 4"]


async def test_each_step_is_graded_on_its_own_output():
    client = ScriptedClient(steps=3)
    await run(client)

    for i, prompt in enumerate(client.graded, 1):
        assert [n for n in range(1, 4) if f"output {n}" in prompt] == [i]


async def test_retry_receives_the_suggestions_and_gives_up_after_the_limit():
    client = ScriptedClient(steps=1, verdicts=[False, False, False])
    await run(client, max_step_retries=2)

    assert len(client.agent_prompts) == 3
    assert "add sources" in client.agent_prompts[1][-1].content
