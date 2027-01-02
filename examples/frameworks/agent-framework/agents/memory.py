"""
Memory Example - Microsoft Agent Framework

Equivalent to: examples/agents/memory.py (PicoAgents)

This example demonstrates how to use ContextProvider for memory injection
in Agent Framework. The ContextProvider pattern is similar to PicoAgents'
memory system but with explicit before_run/after_run hooks.

Run: python examples/frameworks/agent-framework/agents/memory.py

Prerequisites:
    - pip install "agent-framework>=1.29,<2"
    - Set AZURE_OPENAI_ENDPOINT, AZURE_OPENAI_API_KEY and AZURE_OPENAI_MODEL
      (your deployment name)
"""

import asyncio
import os
from typing import Any

from agent_framework import Agent, AgentSession, ContextProvider, SessionContext
from agent_framework.openai import OpenAIChatCompletionClient


class ListMemory(ContextProvider):
    """Simple list-based memory that injects preferences into agent context.

    This is equivalent to PicoAgents' ListMemory - it stores items and
    injects them as additional instructions before each agent call.
    """

    def __init__(self, max_memories: int = 10):
        super().__init__(source_id="list_memory")
        self.memories: list[str] = []
        self.max_memories = max_memories

    def add(self, content: str) -> None:
        """Add a memory item."""
        self.memories.append(content)
        # Keep only the most recent memories
        if len(self.memories) > self.max_memories:
            self.memories = self.memories[-self.max_memories:]

    async def before_run(
        self,
        *,
        agent: Any,
        session: AgentSession,
        context: SessionContext,
        state: dict[str, Any],
    ) -> None:
        """Called before each agent invocation - inject memories as context."""
        if not self.memories:
            return

        # Format memories as additional instructions
        memory_text = "\n".join(f"- {m}" for m in self.memories)
        instructions = f"Consider the following user preferences:\n{memory_text}"

        context.extend_instructions(self.source_id, instructions)

    async def after_run(
        self,
        *,
        agent: Any,
        session: AgentSession,
        context: SessionContext,
        state: dict[str, Any],
    ) -> None:
        """Called after each agent invocation - could update memories here."""
        # In this simple example, we don't auto-extract memories
        # A more advanced implementation could analyze responses
        pass


async def list_memory_example():
    """Minimal ListMemory example using ContextProvider."""
    print("=== LIST MEMORY EXAMPLE (Agent Framework) ===\n")

    # Create Azure client
    client = OpenAIChatCompletionClient(
        model=os.environ.get("AZURE_OPENAI_MODEL", "gpt-4.1-mini"),
        azure_endpoint=os.environ["AZURE_OPENAI_ENDPOINT"],
    )

    # Create memory and add a preference
    memory = ListMemory(max_memories=10)
    memory.add("User loves pirate-style responses")

    # Create agent with memory as context provider
    agent = Agent(
        client=client,
        name="assistant",
        instructions="You are helpful. Use any relevant context.",
        context_providers=[memory],
    )

    # Create a session to maintain conversation state
    session = agent.create_session()

    # Run a query - the agent should respond in pirate style
    result = await agent.run("What's 2+2?", session=session)
    print(f"Response: {result.text}")
    print(f"Memory items: {len(memory.memories)}")

    # Add another preference and ask again
    memory.add("User prefers concise responses")
    result = await agent.run("What's the meaning of life?", session=session)
    print(f"\nResponse: {result.text}")


async def main():
    """Run the memory example."""
    await list_memory_example()


if __name__ == "__main__":
    asyncio.run(main())
