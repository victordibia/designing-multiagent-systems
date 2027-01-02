# Changelog

All notable changes to PicoAgents will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Security

- **The calculator tool could run arbitrary Python.** An expression such as `abs.__self__.exec(...)` escaped its restricted `eval`. `CalculatorTool` now parses the expression and accepts only numbers, arithmetic operators, the built-in constants and calls to its listed functions.

### Added

- `GeminiChatCompletionClient` using Google's OpenAI-compatible endpoint, with AI Studio API-key authentication, tools, structured output, streaming, and serialization.
- Opt-in live Gemini tests for agents, tools, streaming, structured output, and round-robin, AI-driven, and plan-based orchestration.
- **Web search without an API key.** `create_research_tools()` and `WebSearchTool()` now search through Parallel Search MCP when no Tavily or Google credentials are given, so queries go to `search.parallel.ai`. Pass `web_search_provider="disabled"` to leave web search out. Needs `picoagents[mcp]`.

### Fixed

- **Microsoft Agent Framework course samples.** The samples in `course/samples/*/agent_framework` used the 2025 beta API and failed to import on current releases. They now run on `agent-framework` 1.x (tested with 1.29.0).
- **The `frameworks` extra.** It named an `azure` extra that `agent-framework` 1.x does not have, and allowed the old beta. It now asks for `agent-framework>=1.29,<2`, and skips it on Python 3.10, which 1.x does not support.
- Preserve Gemini thought signatures through normal and streaming function calls.
- Read streaming token usage when compatible endpoints attach it to the final choice.

## [0.6.1] - 2027-01-01

### Security

- **The web UI server refuses requests from other websites.** Pages on other sites could send requests to a running `picoagents ui` or `serve()`, including ones that change its settings. Requests with a foreign `Origin` now get a 403, and CORS allows only localhost and the origins listed in `cors_origins` on `WebUIServer`.
- **Frontend build dependencies.** Updated within their current major versions to clear all open Dependabot alerts for `webui/frontend`.

### Fixed

- **Switching agents during a run mixed up conversations.** The reply appeared in the other agent's chat and your message was lost. Each conversation now keeps its own run, which continues while you look at other pages.
- **Stop threw away the partial reply**, and an early stop deleted your message. Both are kept, in the page and on the server.
- **Orchestrator chats lost messages.** An agent that spoke twice replaced its first message, a second question removed the earlier replies, and a reload lost the conversation.
- **Only the last of several tool approvals was shown.** All are listed and the run continues once each has an answer. Pending approvals survive a reload, and sending a new message instead of answering marks them as rejected.
- **Replies showed raw Markdown.** Headings, lists, tables, code blocks and links are rendered. HTML in a reply is shown as text.
- **Model errors looked like normal replies.** They appear as an error with a Try again button.
- **Example tasks were missing for entities passed to `serve(entities=[...])`.**
- **The page went blank on an unknown or malformed address.** It shows a not found page.
- **A frontend built from a fresh clone called `localhost:8080`** whatever port served it. It now calls the server it came from.
- **Workflow page.** State no longer leaks between workflows, failed and cancelled steps are marked, number and true/false inputs are sent with the right type, and the result is shown on its own.
- **History** labels each run with the question it answered instead of the first question of the conversation.
- **Losing the server** shows a banner, and the page recovers when the server is back.
- **Small screens.** History, MCP and Evaluation pages no longer overlap at phone width.
- **Microsoft Agent Framework examples.** The seven samples in `examples/frameworks/agent-framework` used the 2025 beta API and failed to import on current releases. They now run on `agent-framework` 1.x (tested with 1.29.0).

### Changed

- **Chat.** Tool calls appear as they start, with status, arguments and result. The input grows with the text and stays usable during a run, the page follows new output until you scroll up, and messages and code have copy buttons.
- **Accessibility.** Labels, focus order, contrast, dialogs and keyboard use reworked against WCAG 2.2 AA, with support for reduced motion.
- **Debug panel** groups token events into one row and can be resized from the keyboard.
- Deleting a conversation or a dataset asks first.

## [0.6.0] - 2027-01-01

### Fixed

- **Tools failed on the default model.** `gpt-6-luna` rejects tools on Chat Completions unless `reasoning_effort` is `none`, and the clients never sent it. Both the OpenAI and Azure clients now send `none` when a request has tools and the model requires it (`gpt-6-luna`, `gpt-6-sol`, `gpt-6.1-terra`). A `reasoning_effort` you pass is left alone.
- **`PlanBasedOrchestrator` kept going after its plan and grew without limit.** Each turn it saved the history it had sent as if the agent had just written it, so the prompt roughly doubled, and nothing stopped the run once every step was done. It now keeps only new messages, judges each step on that agent's output alone, and stops when the plan is finished. Retries also receive the evaluator's suggested improvements.
- **Failed model calls looked like success.** When the API refused a request, `agent.run()` returned `finish_reason="stop"` and the error was missing from `response.messages`. It now returns `finish_reason="error"` with the error as the last message.
- **Streaming left the connection half read.** The OpenAI and Azure clients stopped at the usage chunk, before the API closed the stream, which could print `aclose(): asynchronous generator is already running`. They now read to the end.
- **`PythonREPLTool` ignored its `workspace`.** Code now runs in the workspace folder, so it can open files the agent wrote there.
- **The Azure client assumed `gpt-6-luna` when only `azure_deployment` was given.** `model` now defaults to the deployment name.
- **`picoagents --version` always printed 0.1.0.** It now prints the installed version.
- **Examples.** The memory examples pass the Azure endpoint, the evaluation examples use the current `EvalRunner` arguments and the `Task`/`RunTrajectory` names, and the optimization example no longer sends `temperature`, which reasoning models reject. Examples on the OpenAI client use `gpt-6-luna`, and Claude examples use `claude-sonnet-5-5` because `claude-sonnet-4-5` is retired. The data visualization workflow draws its charts: it ran the markdown around the code and blocked its own imports. The browser example has enough actions to finish its task, and the `examples` extra includes `seaborn`.
- **WebUI runs never reached the History page.** The web interface streamed agent and orchestrator runs without saving them, so History and the Overview's recent activity stayed empty however much you ran. The execution engine now saves every completed run through the persistence store, the same way `persist=True` does for `run()`.
- **WebUI run timestamps were hours off.** `AgentResponse.timestamp` is naive local time, and the store stamped it as UTC, so a run made a minute ago showed as "8h ago" west of Greenwich. Naive timestamps are now read as local time and converted.
- **History detail showed "No messages" for agent runs.** The page read `response.messages`, which only orchestrator runs have; agent runs keep theirs in `response.context.messages`. Both are read.
- **In-memory workflows had no input form in the WebUI.** `serve(entities=[workflow])` registered the workflow without inferring its input schema, so the page said "No input schema defined" and every execution failed validation. The registry now shares the schema inference used for discovered workflows, and `serve()` names workflows from `metadata.name` instead of `entity_4`.
- **Built-in dataset import was broken in the WebUI.** `/api/eval/builtin-datasets` returned bare names while the import panel expected objects, so every row rendered as "( tasks)" and the import request was sent without a name (422). The endpoint now returns name, description, task count and categories.
- **Evaluation targets created in the WebUI silently ran the wrong model.** The form's template used `model` and `instructions`, which `AgentConfig.from_dict` ignored, and `from_dict` required a `name` the saved config never had. The template now uses the real keys, `model`/`instructions` are accepted as aliases, and the target's name is injected.
- **The default evaluation judge always used OpenAI.** A run whose targets are on Azure or Anthropic scored with an OpenAI client that may have no key, and a failed judge call returned a neutral 5/10 that the results list showed as "passed". The default judge now copies the first target's provider and model, and results whose judge call failed carry a "judge failed" badge.
- **Conversation message count never updated.** The switcher's "Conversation (0 msgs)" stayed at zero because it only refreshed when the menu opened; it now reflects each completed run.
- **Empty assistant bubble on tool-approval turns.** A turn that stopped to ask for approval rendered an empty bubble with a token count above the banner.
- **Cost estimates for OpenAI and Azure OpenAI clients.** Both clients now share one price table (`llm/_openai_pricing.py`) matched longest-prefix-first with date snapshots stripped. The Azure client previously substring-matched `"gpt-4"` inside `"gpt-4.1-mini"` and billed legacy GPT-4 rates ($30/$60 per MTok), about 75x too high; the OpenAI client fell back to GPT-4 rates for any model not in a three-row table. Unknown models now report `cost_estimate=0.0` with a logged warning instead of a wrong number. The table covers the gpt-6 tiers, gpt-4.1, gpt-4o and older ids.
- **OpenTelemetry token metrics were never recorded.** `OpenTelemetryMiddleware` looked for `prompt_tokens`/`completion_tokens` on `Usage`, which has `tokens_input`/`tokens_output`, so `gen_ai.usage.input_tokens` and `output_tokens` were silently skipped. Both field sets are now read.
- **Anthropic client resent empty assistant turns** (issue 32). An empty reply earlier in a conversation was converted to `{"role": "assistant", "content": ""}` and every later request failed with a 400. Empty assistant turns without tool calls are now dropped from the request.
- **`picoagents[persist]` on current SQLModel.** Store timestamps are timezone-aware (`datetime.now(timezone.utc)`), which SQLModel 0.0.4x requires; naive `AgentResponse.timestamp` values are coerced on the way in. `greenlet` is now a declared dependency of the `persist` and `web` extras.
- **`pytest.ini` was ignored.** The file used the `[tool:pytest]` header, which pytest reads only from `setup.cfg`, so `asyncio_mode`, the `integration` marker and the `-m "not integration"` default never applied. Header is now `[pytest]`.

### Changed

- `AgentConfig` and the WebUI evaluation judge default to `gpt-6-luna` instead of `gpt-4o-mini`, which shuts down 2027-01-14.
- **Default models.** OpenAI and Azure OpenAI clients default to `gpt-6-luna` (OpenAI's listed replacement for `gpt-4.1-mini`, which shuts down 2027-01-14). The Anthropic client defaults to `claude-sonnet-5-5` (`claude-sonnet-4-5` retires 2026-11-30). Pass `model=` to keep an older id. Azure users need a deployment named for the new default or must pass `azure_deployment=`.
- `openai` is pinned to `>=1.107.1,<4` instead of `==1.107.1`; the suite passes on 1.107.1 and 3.77.0.
- **Higher minimum versions** for `pydantic`, `sqlmodel`, `fastapi`, `uvicorn`, `greenlet`, `requests`, `typing-extensions` and `python-multipart`, set to a combination that passes the full suite. Some combinations allowed before failed, such as `pydantic` 2.10 with `sqlmodel` 0.0.24.
- `picoagents[rag]` requires `tokenizers<1`. `chromadb` 1.5.9 cannot embed text with `tokenizers` 1.0.
- Anthropic price table gains `claude-opus-5-5` and `claude-haiku-5-5` rows.
- **BREAKING**: `MCPClientManager.get_session()` is now `get_client()`, with no alias. The method returns an `mcp.client.Client`, and the 2026-07-28 protocol has no sessions, so the old name described something the protocol removed. Callers that used the `get_client` alias added in 0.5.0 are unaffected.

### Removed

- The GitHub Models example and README section. GitHub [retired the service](https://docs.github.com/en/github-models) on 2026-07-30. Any other OpenAI-compatible server works through `base_url`.

### Added

- **WebUI on phones.** Below 768px the sidebar is an off-canvas drawer that closes on navigation and the debug panel is a closed-by-default overlay, so the content column no longer collapses to a few words per line.
- Orchestrator runs in the WebUI stream verbose events (`agent_selection`, `agent_execution_start`, `agent_execution_complete`), so the debug panel shows which agent is speaking.
- GitHub Actions: the test suite on Python 3.10 to 3.14 with the MCP and OpenTelemetry extras, on the oldest allowed dependencies, and against the built package. No API keys are needed. A release workflow publishes to PyPI.
- `tests/test_pricing_and_usage.py` covering the fixes above.

## [0.5.0] - 2026-08-10

### Added

- **MCP Playground** (`webui/mcp/`): add and connect MCP servers, invoke tools with generated argument skeletons, answer mid-call input (MRTR) prompts, and read the raw JSON-RPC traffic. Five demo servers ship in `webui/mcp/servers/` covering tools, MRTR, list-changed notifications, MCP Apps (interactive UIs that call tools back over the host bridge), and OAuth-protected resources.
- **Persistence store** (`store/`): SQLModel-backed storage for runs and eval results, behind the `persist` extra. Powers the History page.
- **Evaluation dashboard** (`webui/`): datasets, targets, and batch evaluation runs with live progress, and a link from each result to its recorded trajectory.
- **Completion-check hook** (`_hooks.py`): verifies task completion with an LLM before the agent loop exits.
- `ToolMessage.metadata` for tool-specific data such as sub-agent usage, preserved through the OpenAI and Azure OpenAI clients.

### Changed

- **BREAKING**: MCP integration requires `mcp>=2.0.0` (protocol 2026-07-28). Connections are stateless - `server/discover` replaces the `initialize` handshake. Environments with mcp 1.x now raise an explicit upgrade error instead of silently disabling MCP.
- **BREAKING**: `eval/benchmarks/` was consolidated into `eval/`. `BaseEvalTarget`, `BaseEvalRunner`, `BaseJudge`, and the `benchmarks` submodule are no longer exported from `picoagents.eval` (`BaseEvalJudge` is still exported).
- **BREAKING**: the `picoagents benchmark` CLI command is now `picoagents eval`.
- The built-in dataset `repo_analysis_v1` was replaced by `quick_v1` and `support`; `coding_v1` is unchanged.
- **BREAKING**: removed `POST /api/entities/{id}/run`; its backing method was deleted in 0.3.0, so every call returned a 500. Use `/run/stream`.
- **BREAKING**: agent constructor arguments after `name` are keyword-only. The eval consolidation had reordered them, so 0.4.0 positional calls silently rebound `description` onto `instructions`; they now raise a `TypeError` that names the change and shows the keyword form.
- `picoagents.types.EvalTask` and `EvalTrajectory` still resolve, with a `DeprecationWarning`, to `Task` and `RunTrajectory`. `EvalResult` was removed; use `picoagents.eval.TaskResult`.
- WebUI rebuilt around a collapsible sidebar with URL routing, an Overview landing page reporting what was discovered and from where, and empty states that link to the action they describe.
- `picoagents.__version__` now reads installed package metadata, making `pyproject.toml` the single source of truth. The WebUI no longer carries its own version.

### Fixed

- `pip install picoagents` followed by `import picoagents` failed unless the optional `anthropic` extra was installed. The error is now raised when the Anthropic client is constructed, naming the extra.
- MCP playground presets were empty for anyone who installed from PyPI: the demo servers lived in `examples/`, outside the wheel.
- Eval runs cancelled during server shutdown stayed marked `running` forever.
- The LLM judge returned 5.0 for every criterion whenever the client lacked structured output: the fallback parsed a JSON shape the prompt no longer requested. It now parses the documented shape and logs a scoring failure instead of inventing a neutral score.
- The judge padded unscored criteria with 5.0 and averaged them into `overall`, inflating failing runs; criterion names now match case-insensitively and only real scores are averaged.
- Evaluation tasks that crashed were dropped from the results matrix, letting a broken target outrank a complete one. They are now recorded as zero-scored failures.
- `EvalRunner.run(persist=True)` never wrote anything: a `Path` bound to a string column raised, and the error was swallowed as a warning.
- The first persisted run on a fresh install failed because the runs directory was created after the file was written.
- Two datasets sharing a task id collided on the tasks primary key; task ids are dataset-local and are now stored as `task_key`.
- Built-in eval datasets were excluded from the package by a blanket `*.json` ignore rule, so `picoagents eval run coding_v1` failed on every fresh install.

## [0.4.0] - 2026-02-05

### Added

- **Deterministic loop hooks** (`_hooks.py`): `BaseStartHook` and `BaseEndHook` for injecting instructions before the first LLM call and resuming the loop when the agent would stop. Includes `PlanningHook` (forces task planning) and `CompletionCheckHook` (verifies todo completion before allowing stop). Composable `TerminationCondition` with `|` / `&` operators.
- **Context compaction strategies** (`compaction.py`): `CompactionStrategy` protocol called before each LLM call. `HeadTailCompaction` preserves system prompt + recent work while dropping middle messages, respecting atomic groups (tool calls + results stay together). `SlidingWindowCompaction` keeps system message + most recent messages. `NoCompaction` baseline for benchmarking. Token counting via tiktoken with character-estimation fallback.
- **Context engineering tools** (`tools/_context_tools.py`): `TaskTool` for spawning sub-agents in isolated contexts (explore, research, general types). `TodoWriteTool` / `TodoReadTool` / `TodoListSessionsTool` for file-backed task tracking with session management. `SkillsTool` for progressive disclosure via SKILL.md files. `MultiEditTool` for atomic multi-file edits. Factory function `create_context_engineering_tools()`.
- **Benchmark CLI system** (`eval/benchmarks/`): `picoagents benchmark list|run|results` CLI commands. Built-in datasets (`coding_v1`, `repo_analysis_v1`). `AgentConfig` for declarative agent configuration comparison. `BenchmarkRunner`, `BenchmarkMiddleware`, and analysis formatters. Targets: `PicoAgentTarget`, `ClaudeCodeTarget`, `CallableTarget`.
- **Instruction presets** (`_instructions.py`): `get_instructions()` for loading reusable system prompt templates.
- **Built-in skills** (`skills/`): Shipped code-review skill with SKILL.md frontmatter format.
- **Code-along book examples** (`code_along/`): Four progressive files building a minimal agent from zero - core loop, tools, memory, streaming - with API compatibility test.

### Changed

- Agent `__init__` accepts `compaction`, `start_hooks`, and `end_hooks` parameters
- Agent tool loop integrates compaction (before each LLM call) and hooks (before first call, on exit)
- Renamed `context_strategy` parameter to `compaction` for clarity
- Renamed strategy classes: `HeadTailStrategy` → `HeadTailCompaction`, `SlidingWindowStrategy` → `SlidingWindowCompaction`, `NoCompactionStrategy` → `NoCompaction`, `ContextStrategy` → `CompactionStrategy`

## [0.3.2] - 2025-12-28

### Fixed

- Fixed `AgentResponse.__str__()` to display full conversation content instead of only metadata. Previously, printing a response would only show usage statistics; now it shows all messages followed by usage stats.

### Changed

- Improved user experience when printing agent responses - users can now simply `print(response)` to see the complete conversation history.

## [0.3.1] - 2025-11-23

### Added

- Anthropic Claude model client with full API support
- GitHub Models integration example
- Agent-as-tool result strategies for flexible output handling
- Context engineering examples

### Changed

- Updated model client tests for better coverage and reliability
- Improved workflow integration tests with proper Pydantic model handling
- Enhanced WebUI workflow view components

### Fixed

- Fixed Anthropic model name in tests (claude-3-5-haiku-20241022)
- Fixed CancellationToken import path in workflow tests
- Fixed workflow step progress events test with correct function signatures
- Updated OpenAI test to use gpt-4.1-mini model

## [0.3.0] - 2025-11-10

### Added

- Model Context Protocol (MCP) integration with complete client implementation
  - MCP client, configuration, and transport layers
  - MCP tool wrapper for seamless integration with PicoAgents tools
  - Examples and comprehensive test coverage
- Software Engineering (SWE) agent implementation with full documentation
- Enhanced evaluation framework with comprehensive evaluation system
  - Expected answer generation utilities
  - Results tracking and visualization
  - Updated composite and LLM judges
- YouTube caption tool for extracting transcripts
- List memory example demonstrating memory management patterns
- Context inspector component in Web UI for debugging agent context
- Message handling and entity execution hooks in Web UI frontend
- Workflow progress tracking with dedicated test coverage
- Premium samples collection with documentation

### Changed

- Enhanced research tools with improved capabilities
- Improved Web UI execution handling and state management
- Updated agent and orchestration examples with better patterns
- Refined LLM client implementations (OpenAI and Azure OpenAI) for better error handling
- Improved workflow runner with enhanced progress reporting
- Updated evaluation results with new metrics and visualizations
- Enhanced memory tool with better examples

### Fixed

- Test mocks now properly use AgentContext matching real Agent behavior
- Web UI frontend dependency updates for security and compatibility
- Tool initialization and registration improvements
- Message handling in agent communication

## [0.2.3] - 2025-10-22

### Added

- OpenTelemetry integration following Gen-AI semantic conventions with automatic instrumentation
- Workflow checkpoint system with file and memory storage backends for state persistence
- Tool approval system with `@tool` decorator and `ApprovalMode` support for human-in-the-loop workflows
- Enhanced middleware pipeline with approval flow hooks and tool execution monitoring
- Context management improvements with agent-specific context support
- Memory tools for persistent agent memory across sessions
- Poethepoet task automation (run `poe test`, `poe check`, etc.)
- Example tasks display component in Web UI
- Tool approval banner in Web UI for interactive approval workflows
- Comprehensive examples for memory management, OpenTelemetry, tool approval, and checkpointing

### Changed

- Improved Web UI debug panel with detailed execution traces
- Enhanced middleware system with better error handling and event emission
- Reorganized test structure: workflow tests moved to `tests/workflow/`
- Updated frontend build artifacts with latest React components

### Removed

- Deprecated planning tools module (functionality moved to core tools)
- Old workflow test files from `src/picoagents/workflow/tests/`

## [0.2.2] - 2025-10-11

### Changed

- Update default model to gpt-4.1-mini
- Add examples gallery to web UI for browsing and loading sample agents

## [0.2.1] - 2025-10-11

### Changed

- Update README documentation

## [0.2.0] - 2025-10-11

### Added

- Web UI integration with auto-discovery of agents, workflows, and orchestrators
- Updated examples directory structure

### Changed

- Moved examples from picoagents/examples to root examples/ directory for better organization

## [0.1.2] - 2024

### Initial Release

- Core agent implementation with tool support
- Workflow engine with DAG-based execution
- Orchestration patterns (round-robin, AI-driven, plan-based)
- Memory management system
- Evaluation framework
- Comprehensive test suite
