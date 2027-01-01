"""
Execution engine for PicoAgents WebUI.

Streams raw PicoAgent events with session context management.
"""

import logging
from typing import Any, AsyncGenerator, List, Optional

from .._cancellation_token import CancellationToken
from ..context import AgentContext
from ..messages import AssistantMessage, Message, ToolMessage, UserMessage
from ..types import (
    AgentResponse,
    ChatCompletionChunk,
    OrchestrationResponse,
    ToolCallEvent,
)
from ..workflow import WorkflowRunner
from ._models import WebUIStreamEvent
from ._sessions import SessionManager

logger: logging.Logger = logging.getLogger(__name__)


def _is_cancel_notice(event: Any) -> bool:
    """Whether this is the message an agent sends when stopped, not a model reply."""
    return (
        isinstance(event, AssistantMessage)
        and event.usage is None
        and event.content == "Agent execution was cancelled"
    )


def _record_last_run(
    context: AgentContext, finish_reason: str, detail: Optional[str] = None
) -> None:
    """Remember how the run ended so the UI can show it again after a reload."""
    context.metadata["last_run"] = {"finish_reason": finish_reason, "detail": detail}


def _close_open_tool_calls(context: AgentContext, reason: str) -> None:
    """Answer tool calls that never got a result.

    Model APIs reject a history in which a tool call has no matching result,
    so a run that stopped early would make every later message fail.
    """
    answered = {m.tool_call_id for m in context.messages if isinstance(m, ToolMessage)}
    for message in list(context.messages):
        for call in getattr(message, "tool_calls", None) or []:
            if call.call_id not in answered:
                context.add_message(
                    ToolMessage(
                        content=reason,
                        source="system",
                        tool_call_id=call.call_id,
                        tool_name=call.tool_name,
                        success=False,
                        error=reason,
                    )
                )
    context.pending_approval_requests = []
    context.pending_tool_calls = {}


def _orchestrator_task(
    earlier: List[Message], new_messages: List[Message]
) -> List[Message]:
    """Build an orchestrator's task for a follow-up message.

    Earlier turns go in as one message. Passed separately, they would count
    towards message-based termination and cut the new turn short.
    """
    transcript = "\n\n".join(
        f"{m.source}: {m.content}"
        for m in earlier
        if m.role in ("user", "assistant") and m.content
    )
    if not transcript:
        return new_messages
    summary = UserMessage(
        content=f"Conversation so far:\n\n{transcript}", source="user"
    )
    return [summary, *new_messages]


class ExecutionEngine:
    """Engine for executing PicoAgents entities with session management."""

    def __init__(self, session_manager: SessionManager, store: Any = None) -> None:
        """Initialize execution engine.

        Args:
            session_manager: Session manager for tracking executions
            store: Optional PicoStore. When present, every completed agent and
                orchestrator run is saved so it appears on the History page,
                the same way ``persist=True`` does for ``run()``.
        """
        self.session_manager = session_manager
        self.store = store

    async def _persist(self, kind: str, entity: Any, response: Any) -> None:
        """Save a finished run; never let a storage error break the stream."""
        if self.store is None:
            return
        try:
            if kind == "agent":
                await self.store.save_agent_run(entity, response)
            else:
                await self.store.save_orchestrator_run(entity, response)
        except Exception as e:
            logger.warning(f"Failed to persist {kind} run: {e}")

    async def execute_agent_stream(
        self,
        agent: Any,
        messages: List[Message],
        session_id: Optional[str] = None,
        stream_tokens: bool = True,
        approval_responses: Optional[List[Any]] = None,
        cancellation_token: Optional[CancellationToken] = None,
    ) -> AsyncGenerator[str, None]:
        """Stream raw PicoAgent events with session management.

        Args:
            agent: Agent object to execute
            messages: New messages to add to session
            session_id: Optional existing session ID (creates new if None)
            stream_tokens: Enable token-level streaming
            approval_responses: Optional tool approval responses to inject into context
            cancellation_token: Optional token to cancel execution

        Yields:
            Server-sent events containing raw PicoAgent events
        """
        # Create or get existing session
        if session_id is None:
            session_id = self.session_manager.create_session_id()

        # Use both id and name - prefer id for consistency
        entity_id = getattr(agent, "id", None) or getattr(agent, "name", "unknown")
        context = await self.session_manager.get_or_create(
            session_id, entity_id, "agent"
        )

        # Inject approval responses into context before adding messages
        if approval_responses:
            for response in approval_responses:
                context.add_approval_response(response)
        elif messages:
            # Sending a message instead of deciding leaves the call unanswered
            _close_open_tool_calls(
                context, "Not run: the user sent a new message instead of approving."
            )

        # Add new messages to context
        for msg in messages:
            context.add_message(msg)

        partial_reply = ""  # tokens streamed for a reply that is not finished
        finished = False
        try:
            # Stream raw PicoAgent events
            # Don't pass messages as task since we already added them to context
            # The agent will use context.messages directly
            async for event in agent.run_stream(
                task=None,  # Context already has messages
                context=context,
                verbose=True,
                stream_tokens=stream_tokens,
                cancellation_token=cancellation_token,
            ):
                if isinstance(event, ChatCompletionChunk):
                    partial_reply += event.content or ""
                elif isinstance(event, (AssistantMessage, ToolCallEvent)):
                    if not _is_cancel_notice(event):
                        partial_reply = ""

                # Transform AgentResponse to include messages at top level for frontend
                if isinstance(event, AgentResponse):
                    _record_last_run(context, event.finish_reason)
                    # Extract messages from context for frontend compatibility
                    event_data = {
                        "messages": [msg.model_dump() for msg in event.context.messages] if event.context else [],
                        "usage": event.usage.model_dump(),
                        "source": event.source,
                        "finish_reason": event.finish_reason,
                        "timestamp": event.timestamp.isoformat(),
                    }
                    wrapped_event = WebUIStreamEvent(
                        session_id=session_id,
                        event=event_data,
                    )
                else:
                    # Wrap the raw event with session context
                    wrapped_event = WebUIStreamEvent(
                        session_id=session_id,
                        event=event,  # Raw PicoAgent event
                    )

                yield f"data: {wrapped_event.model_dump_json()}\n\n"

                if isinstance(event, AgentResponse):
                    await self._persist("agent", agent, event)

            # Update session with final context
            # Agent has already updated context.messages internally
            finished = True
            await self.session_manager.update(session_id, context)

        except Exception as e:
            logger.error(f"Error in agent streaming execution: {e}")
            finished = True
            _record_last_run(context, "error", str(e))
            error_event = WebUIStreamEvent(
                session_id=session_id, event={"event_type": "error", "message": str(e)}
            )
            yield f"data: {error_event.model_dump_json()}\n\n"
        finally:
            # The client stopped the run or disconnected: keep what it was shown.
            if not finished:
                _close_open_tool_calls(context, "Stopped by the user.")
                if partial_reply:
                    context.add_message(
                        AssistantMessage(content=partial_reply, source=entity_id)
                    )
                _record_last_run(context, "cancelled")
                await self.session_manager.update(session_id, context)

    async def execute_orchestrator_stream(
        self,
        orchestrator: Any,
        messages: List[Message],
        session_id: Optional[str] = None,
        cancellation_token: Optional[CancellationToken] = None,
    ) -> AsyncGenerator[str, None]:
        """Stream raw orchestrator events with session management.

        Args:
            orchestrator: Orchestrator object to execute
            messages: New messages to add to session
            session_id: Optional existing session ID
            cancellation_token: Optional token to cancel execution

        Yields:
            Server-sent events containing raw orchestrator events
        """
        if session_id is None:
            session_id = self.session_manager.create_session_id()

        # Use both id and name - prefer id for consistency
        entity_id = getattr(orchestrator, "id", None) or getattr(orchestrator, "name", "unknown")
        context = await self.session_manager.get_or_create(
            session_id, entity_id, "orchestrator"
        )

        task = _orchestrator_task(context.messages, messages)

        # Add new messages to context
        for msg in messages:
            context.add_message(msg)

        finished = False
        try:
            # Stream raw orchestrator events
            async for event in orchestrator.run_stream(
                task, cancellation_token=cancellation_token, verbose=True
            ):
                if isinstance(event, (AssistantMessage, ToolMessage)):
                    if not _is_cancel_notice(event):
                        context.add_message(event)
                elif isinstance(event, OrchestrationResponse):
                    _record_last_run(context, "stop", event.stop_message.content)

                wrapped_event = WebUIStreamEvent(
                    session_id=session_id, event=event
                )
                yield f"data: {wrapped_event.model_dump_json()}\n\n"

                if isinstance(event, OrchestrationResponse):
                    await self._persist("orchestrator", orchestrator, event)

            # Update session
            finished = True
            await self.session_manager.update(session_id, context)

        except Exception as e:
            logger.error(f"Error in orchestrator streaming: {e}")
            finished = True
            _record_last_run(context, "error", str(e))
            error_event = WebUIStreamEvent(
                session_id=session_id, event={"event_type": "error", "message": str(e)}
            )
            yield f"data: {error_event.model_dump_json()}\n\n"
        finally:
            if not finished:
                _record_last_run(context, "cancelled")
                await self.session_manager.update(session_id, context)

    async def execute_workflow_stream(
        self,
        workflow: Any,
        input_data: Any,
        session_id: Optional[str] = None,
        cancellation_token: Optional[CancellationToken] = None,
    ) -> AsyncGenerator[str, None]:
        """Stream raw workflow events with session management.

        Args:
            workflow: Workflow object to execute
            input_data: Input data for workflow
            session_id: Optional existing session ID
            cancellation_token: Optional token to cancel execution

        Yields:
            Server-sent events containing raw workflow events
        """
        if session_id is None:
            session_id = self.session_manager.create_session_id()

        # Use both id and name - prefer id for consistency
        entity_id = getattr(workflow, "id", None) or getattr(workflow, "name", "unknown")
        context = await self.session_manager.get_or_create(
            session_id, entity_id, "workflow"
        )

        # Store input data in metadata
        context.metadata["last_input"] = input_data

        try:
            # Create workflow runner and stream events
            runner = WorkflowRunner()
            async for event in runner.run_stream(
                workflow, input_data, cancellation_token=cancellation_token
            ):
                wrapped_event = WebUIStreamEvent(
                    session_id=session_id, event=event
                )
                yield f"data: {wrapped_event.model_dump_json()}\n\n"

            # Update session
            await self.session_manager.update(session_id, context)

        except Exception as e:
            logger.error(f"Error in workflow streaming: {e}")
            error_event = WebUIStreamEvent(
                session_id=session_id, event={"event_type": "error", "message": str(e)}
            )
            yield f"data: {error_event.model_dump_json()}\n\n"
