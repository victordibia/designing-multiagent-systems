"""
Handoff Orchestration Example - Microsoft Agent Framework

This example demonstrates the handoff pattern where a triage agent
routes requests to specialized agents. This pattern is native to
Agent Framework and shows a powerful orchestration capability.

The triage agent receives all user input first and decides which
specialist (refund, shipping, or general support) should handle it.

Run: python examples/frameworks/agent-framework/orchestration/handoff.py

Prerequisites:
    - pip install "agent-framework>=1.29,<2"
    - Set AZURE_OPENAI_ENDPOINT, AZURE_OPENAI_API_KEY and AZURE_OPENAI_MODEL
      (your deployment name)
"""

import asyncio
import os

from agent_framework import Agent, AgentResponse, WorkflowEvent, WorkflowRunState
from agent_framework.openai import OpenAIChatCompletionClient
from agent_framework.orchestrations import HandoffAgentUserRequest, HandoffBuilder


def create_agents(client: OpenAIChatCompletionClient):
    """Create triage and specialist agents.

    HandoffBuilder requires require_per_service_call_history_persistence on
    every agent, so that saved history matches the intercepted handoff calls.
    """

    # Triage agent - routes to specialists
    triage = Agent(
        client=client,
        name="triage_agent",
        instructions=(
            "You are frontline support triage. Read the user message and decide "
            "whether to hand off to refund_agent, shipping_agent, or support_agent. "
            "Provide a brief response and call the appropriate handoff tool "
            "(handoff_to_refund_agent, handoff_to_shipping_agent, or "
            "handoff_to_support_agent) when delegation is needed."
        ),
        require_per_service_call_history_persistence=True,
    )

    # Refund specialist
    refund = Agent(
        client=client,
        name="refund_agent",
        instructions=(
            "You handle refund workflows. Ask for order identifiers if needed "
            "and outline the refund steps clearly."
        ),
        require_per_service_call_history_persistence=True,
    )

    # Shipping specialist
    shipping = Agent(
        client=client,
        name="shipping_agent",
        instructions=(
            "You resolve shipping and delivery issues. Clarify the problem "
            "and describe actions to remedy it."
        ),
        require_per_service_call_history_persistence=True,
    )

    # General support
    support = Agent(
        client=client,
        name="support_agent",
        instructions=(
            "You are general support. Offer empathetic troubleshooting for "
            "issues that don't match other specialists."
        ),
        require_per_service_call_history_persistence=True,
    )

    return triage, refund, shipping, support


def process_events(events: list[WorkflowEvent]) -> list[WorkflowEvent]:
    """Print events and return any pending user input requests."""
    requests: list[WorkflowEvent] = []

    for event in events:
        if event.type == "status":
            if event.state in {
                WorkflowRunState.IDLE,
                WorkflowRunState.IDLE_WITH_PENDING_REQUESTS,
            }:
                print(f"[Status: {event.state.name}]")

        elif event.type == "handoff_sent":
            print(f"[Handoff: {event.data.source} -> {event.data.target}]")

        elif event.type == "output" and isinstance(event.data, AgentResponse):
            # Each agent's reply arrives as its own output event
            for msg in event.data.messages:
                if msg.text:
                    print(f"  {msg.author_name}: {msg.text}")

        elif event.type == "request_info":
            if isinstance(event.data, HandoffAgentUserRequest):
                requests.append(event)

    return requests


async def main():
    """Demonstrate handoff orchestration with scripted responses."""
    print("=== Handoff Orchestration Example (Agent Framework) ===\n")

    # Create Azure client
    client = OpenAIChatCompletionClient(
        model=os.environ.get("AZURE_OPENAI_MODEL", "gpt-4.1-mini"),
        azure_endpoint=os.environ["AZURE_OPENAI_ENDPOINT"],
    )

    # Create agents
    triage, refund, shipping, support = create_agents(client)

    # Build handoff workflow
    workflow = (
        HandoffBuilder(
            name="customer_support",
            participants=[triage, refund, shipping, support],
            # Stop after 3 user messages
            termination_condition=lambda conv: (
                sum(1 for m in conv if m.role == "user") >= 3
            ),
        )
        .with_start_agent(triage)
        # Only triage hands off (by default every agent can hand off to any other).
        # The builder warns that the specialists have no handoffs, as intended here.
        .add_handoff(triage, [refund, shipping, support])
        # Send each user reply to triage, not to the last specialist
        .enable_return_to_previous(False)
        .build()
    )

    # Scripted user responses (in production, these would be real user input)
    scripted_responses = [
        "My order #12345 hasn't arrived yet. It's been 2 weeks!",
        "Yes, please help me track it or get a refund.",
    ]

    # Start workflow
    print("Starting customer support workflow...\n")
    initial_message = "Hello, I need help with an order."
    print(f"[User]: {initial_message}")

    events = await workflow.run(initial_message, include_status_events=True)
    pending = process_events(events)

    # Process request/response cycle
    while pending and scripted_responses:
        user_response = scripted_responses.pop(0)
        print(f"\n[User]: {user_response}")

        # Send response to all pending requests
        responses = {
            req.request_id: HandoffAgentUserRequest.create_response(user_response)
            for req in pending
        }
        events = await workflow.run(responses=responses, include_status_events=True)
        pending = process_events(events)

    print("\n=== Workflow Complete ===")


if __name__ == "__main__":
    asyncio.run(main())
