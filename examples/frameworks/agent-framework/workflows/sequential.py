"""
Sequential Workflow Example - Microsoft Agent Framework

Equivalent to: examples/workflows/sequential.py (PicoAgents)

This example demonstrates a sequential workflow where agents process
a task one after another, passing conversation context forward.

In PicoAgents, we use Workflow.chain() with FunctionSteps.
In Agent Framework, we use SequentialBuilder with agents.

Run: python examples/frameworks/agent-framework/workflows/sequential.py

Prerequisites:
    - pip install "agent-framework>=1.29,<2"
    - Set AZURE_OPENAI_ENDPOINT, AZURE_OPENAI_API_KEY and AZURE_OPENAI_MODEL
      (your deployment name)
"""

import asyncio
import os

from agent_framework import Agent, AgentResponseUpdate
from agent_framework.openai import OpenAIChatCompletionClient
from agent_framework.orchestrations import SequentialBuilder


async def main():
    """Run a sequential workflow with researcher -> writer -> editor."""
    print("=== Sequential Workflow Example (Agent Framework) ===\n")

    # Create Azure client
    client = OpenAIChatCompletionClient(
        model=os.environ.get("AZURE_OPENAI_MODEL", "gpt-4.1-mini"),
        azure_endpoint=os.environ["AZURE_OPENAI_ENDPOINT"],
    )

    # Create specialized agents
    researcher = Agent(
        client=client,
        name="researcher",
        instructions=(
            "You are a researcher. Provide 2-3 key facts and data points "
            "about the topic. Be concise and factual."
        ),
    )

    writer = Agent(
        client=client,
        name="writer",
        instructions=(
            "You are a writer. Take the research provided and turn it into "
            "a short, engaging paragraph (2-3 sentences). Make it accessible."
        ),
    )

    editor = Agent(
        client=client,
        name="editor",
        instructions=(
            "You are an editor. Review the content and make minor improvements "
            "for clarity and flow. Output the final polished version."
        ),
    )

    # Build sequential workflow using SequentialBuilder
    # This is equivalent to PicoAgents' Workflow.chain()
    # output_from="all" streams every agent, not only the last one
    workflow = SequentialBuilder(
        participants=[researcher, writer, editor],
        output_from="all",
    ).build()

    # Run the workflow
    task = "Write about the benefits of electric vehicles"
    print(f"Task: {task}\n")
    print("=== Workflow Execution ===\n")

    current_agent = None
    async for event in workflow.run(task, stream=True):
        if event.type == "output" and isinstance(event.data, AgentResponseUpdate):
            # Print agent header when switching
            if current_agent != event.executor_id:
                if current_agent is not None:
                    print("\n")
                print(f"--- {event.executor_id} ---")
                current_agent = event.executor_id

            # Print streamed text
            if event.data.text:
                print(event.data.text, end="", flush=True)

    print("\n\n=== Workflow Complete ===")


if __name__ == "__main__":
    asyncio.run(main())
