# Microsoft Agent Framework Examples

These examples demonstrate the same patterns from PicoAgents implemented using Microsoft's Agent Framework. Note that Microsoft's Agent Framework is built by the same team that developed AutoGen and Semantic Kernel and is the successor to both libraries.

## Setup

Tested with `agent-framework` 1.29.0 (Python 3.11 or later). Names from the 2025 beta releases, such as `ChatAgent` and `ai_function`, no longer exist in 1.x.

```bash
pip install "agent-framework>=1.29,<2"

export AZURE_OPENAI_ENDPOINT="https://your-resource.openai.azure.com/"
export AZURE_OPENAI_API_KEY="your-api-key"
export AZURE_OPENAI_MODEL="gpt-4.1-mini"  # your deployment name
```

To use the Azure CLI instead of a key, run `az login` and pass `credential=AzureCliCredential()` (from `azure.identity`) to the client. `agents/middleware.py` already signs in this way, through `DefaultAzureCredential`.

The samples use `OpenAIChatCompletionClient`, which calls the Chat Completions API. Some reasoning models, such as `gpt-6-luna`, accept tools there only with `default_options={"reasoning_effort": "none"}` on the `Agent`.

## Examples

### Agents

| Example                       | PicoAgents Equivalent         | Description                             |
| ----------------------------- | ----------------------------- | --------------------------------------- |
| `agents/basic_agent.py`       | `agents/basic-agent.py`       | Agent with weather and calculator tools |
| `agents/memory.py`            | `agents/memory.py`            | Context provider for memory injection   |
| `agents/structured_output.py` | `agents/structured-output.py` | Pydantic model responses                |
| `agents/middleware.py`        | `agents/middleware.py`        | Logging, security and rate limiting     |

### Workflows

| Example                   | PicoAgents Equivalent     | Description               |
| ------------------------- | ------------------------- | ------------------------- |
| `workflows/sequential.py` | `workflows/sequential.py` | Sequential agent pipeline |

### Orchestration

| Example                        | PicoAgents Equivalent          | Description                    |
| ------------------------------ | ------------------------------ | ------------------------------ |
| `orchestration/round_robin.py` | `orchestration/round-robin.py` | Poet and critic collaboration  |
| `orchestration/handoff.py`     | (new pattern)                  | Agent-to-agent handoff routing |

## Key Differences from PicoAgents

1. **Stateless agents**: Agent Framework agents don't store conversation history internally - use `AgentSession` for state
2. **Context providers**: More structured approach to memory injection with `before_run()` and `after_run()` hooks
3. **Workflow builders**: `WorkflowBuilder` for custom graphs, and ready-made patterns (`SequentialBuilder`, `HandoffBuilder`, etc.) in `agent_framework.orchestrations`
4. **Event streaming**: Workflows emit a single `WorkflowEvent` class; check `event.type` (`output`, `status`, `request_info`, etc.)

## Running Examples

```bash
# From the examples/frameworks/agent-framework directory
python agents/basic_agent.py
python workflows/sequential.py
python orchestration/round_robin.py
```
