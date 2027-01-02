/**
 * Chat state for agents and orchestrators, keyed by session id.
 *
 * The server owns the conversation. This module mirrors it while a run
 * streams, and takes the server's copy whenever it is sent one.
 */

import { RunStore, useRunState } from "@/lib/run-store";
import { ApiError, apiClient } from "@/services/api";
import type {
  AssistantMessage,
  LastRun,
  Message,
  StreamEvent,
  ToolApprovalRequest,
  ToolApprovalResponse,
  ToolCallRequest,
} from "@/types";
import { isAssistantMessage, isToolMessage } from "@/types";

const MAX_EVENTS = 500;

export interface ChatState {
  messages: Message[];
  isLoaded: boolean;
  isRunning: boolean;
  /** Index of the assistant message still receiving tokens. */
  streamingIndex: number | null;
  /** Which agent is working, or which tool is running. */
  activity: string | null;
  approvals: ToolApprovalRequest[];
  lastRun: LastRun | null;
  /** True when the last message never reached the server. */
  isUnsent: boolean;
  events: StreamEvent[];
  draft: string;
}

const EMPTY: ChatState = {
  messages: [],
  isLoaded: false,
  isRunning: false,
  streamingIndex: null,
  activity: null,
  approvals: [],
  lastRun: null,
  isUnsent: false,
  events: [],
  draft: "",
};

const store = new RunStore<ChatState>(EMPTY);
const controllers = new Map<string, AbortController>();

export function useChat(sessionId: string | undefined): ChatState {
  return useRunState(store, sessionId ?? "");
}

// ---------------------------------------------------------------------------
// Stream events -> state
// ---------------------------------------------------------------------------

function addToken(state: ChatState, content: string, source: string): ChatState {
  const index = state.streamingIndex;
  if (index === null) {
    const message: AssistantMessage = { role: "assistant", content, source };
    return {
      ...state,
      messages: [...state.messages, message],
      streamingIndex: state.messages.length,
    };
  }
  const messages = [...state.messages];
  messages[index] = { ...messages[index], content: messages[index].content + content };
  return { ...state, messages };
}

function addToolCall(state: ChatState, call: ToolCallRequest, source: string): ChatState {
  const activity = `Running ${call.tool_name}`;
  const isKnown = state.messages.some(
    (m) => isAssistantMessage(m) && m.tool_calls?.some((c) => c.call_id === call.call_id)
  );
  // Resuming after an approval announces the same call again.
  if (isKnown) return { ...state, activity };

  const messages = [...state.messages];
  const last = messages[messages.length - 1];
  const canAttach =
    last && isAssistantMessage(last) && (state.streamingIndex !== null || last.tool_calls);
  if (canAttach) {
    messages[messages.length - 1] = { ...last, tool_calls: [...(last.tool_calls ?? []), call] };
  } else {
    messages.push({ role: "assistant", content: "", source, tool_calls: [call] });
  }
  return { ...state, messages, streamingIndex: null, activity };
}

function addMessage(state: ChatState, message: Message): ChatState {
  if (message.role === "user" || message.role === "system") return state;
  const messages = [...state.messages];
  if (isAssistantMessage(message) && state.streamingIndex !== null) {
    messages[state.streamingIndex] = message;
  } else {
    messages.push(message);
  }
  return { ...state, messages, streamingIndex: null };
}

function applyEvent(state: ChatState, event: StreamEvent, source: string): ChatState {
  const data = event.data;
  const next = { ...state, events: [...state.events.slice(1 - MAX_EVENTS), event] };
  switch (event.type) {
    case "model_call":
      return { ...next, streamingIndex: null, activity: null };
    case "token_chunk":
      return data.content ? addToken({ ...next, activity: null }, data.content, source) : next;
    case "tool_call":
      return addToolCall(
        next,
        { call_id: data.call_id, tool_name: data.tool_name, parameters: data.parameters },
        source
      );
    case "tool_approval":
      return { ...next, approvals: [...next.approvals, data.approval_request] };
    case "message":
      return addMessage(next, data);
    case "agent_selection":
      return { ...next, activity: `${data.selected_agent} is working` };
    case "error":
      // The server could not finish the run. An error inside the run arrives
      // as a message as well, and in the finish reason.
      return data.message
        ? { ...next, lastRun: { finish_reason: "error", detail: data.message } }
        : next;
    case "complete":
      if (data.stop_message) {
        return { ...next, lastRun: { finish_reason: "stop", detail: data.stop_message.content } };
      }
      return { ...next, messages: data.messages, lastRun: { finish_reason: data.finish_reason } };
    default:
      return next;
  }
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

/** Fetch a conversation from the server, unless a run is already filling it. */
export async function loadChat(sessionId: string): Promise<void> {
  if (store.get(sessionId).isRunning) return;
  let conversation;
  try {
    conversation = await apiClient.getSessionMessages(sessionId);
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) throw error;
    // The server keeps conversations in memory, so a restart forgets them.
    store.update(
      sessionId,
      (s) => ({
        ...s,
        isLoaded: true,
        approvals: [],
        lastRun: s.messages.length > 0 ? { finish_reason: "forgotten" } : null,
      }),
      { now: true }
    );
    return;
  }
  const { messages, pending_approvals, last_run } = conversation;
  store.update(
    sessionId,
    (s) =>
      s.isRunning
        ? s
        : {
            ...s,
            // An unsent message exists only here; keep it on screen.
            messages: s.isUnsent ? s.messages : messages,
            approvals: pending_approvals ?? [],
            lastRun: s.isUnsent ? s.lastRun : (last_run ?? null),
            isLoaded: true,
          },
    { now: true }
  );
}

interface SendOptions {
  entityId: string;
  entityName: string;
  sessionId: string;
  messages: Message[];
  approvals?: ToolApprovalResponse[];
  streamTokens: boolean;
}

export async function sendMessages({
  entityId,
  entityName,
  sessionId,
  messages,
  approvals,
  streamTokens,
}: SendOptions): Promise<void> {
  if (store.get(sessionId).isRunning) return;
  const controller = new AbortController();
  controllers.set(sessionId, controller);
  const openApprovals = store.get(sessionId).approvals;
  store.update(
    sessionId,
    (s) => ({
      ...s,
      messages: [...s.messages, ...messages],
      isLoaded: true,
      isRunning: true,
      streamingIndex: null,
      activity: null,
      approvals: [],
      lastRun: null,
      isUnsent: false,
    }),
    { now: true }
  );

  let didStart = false;
  let didFinish = false;
  let failure: LastRun | null = null;
  try {
    const stream = apiClient.streamEntityExecution(
      entityId,
      {
        messages,
        session_id: sessionId,
        stream_tokens: streamTokens,
        approval_responses: approvals,
      },
      controller.signal
    );
    for await (const event of stream) {
      didStart = true;
      if (event.type === "complete" || event.type === "error") didFinish = true;
      store.update(sessionId, (s) => applyEvent(s, event, entityName));
    }
    if (!didFinish) failure = { finish_reason: "disconnected" };
  } catch (error) {
    if (controller.signal.aborted) failure = { finish_reason: "cancelled" };
    else if (didStart) failure = { finish_reason: "disconnected" };
    else {
      const detail = error instanceof Error ? error.message : String(error);
      failure = { finish_reason: "error", detail };
    }
  }
  controllers.delete(sessionId);
  const isUnsent = !didStart && !controller.signal.aborted;
  store.update(
    sessionId,
    (s) => ({
      ...s,
      isRunning: false,
      streamingIndex: null,
      activity: null,
      isUnsent: isUnsent && messages.length > 0,
      approvals: isUnsent ? openApprovals : s.approvals,
      lastRun: failure ?? s.lastRun,
    }),
    { now: true }
  );
}

export function stopChat(sessionId: string): void {
  controllers.get(sessionId)?.abort();
}

/** Messages to send again: everything the user said since the last reply.
 *  A message the server never got is taken off the screen first. */
export function takeLastUserTurn(sessionId: string): Message[] {
  const { messages, isUnsent } = store.get(sessionId);
  let end = messages.length;
  while (end > 0 && messages[end - 1].role !== "user") end--;
  let start = end;
  while (start > 0 && messages[start - 1].role === "user") start--;
  if (isUnsent) {
    store.update(sessionId, (s) => ({ ...s, messages: s.messages.slice(0, start) }));
  }
  return messages.slice(start, end);
}

export function setDraft(sessionId: string, draft: string): void {
  store.update(sessionId, (s) => ({ ...s, draft }), { now: true });
}

export function clearEvents(sessionId: string): void {
  store.update(sessionId, (s) => ({ ...s, events: [] }), { now: true });
}

// ---------------------------------------------------------------------------
// Derived values
// ---------------------------------------------------------------------------

export function totalUsage(messages: Message[]): { input: number; output: number } {
  let input = 0;
  let output = 0;
  for (const message of messages) {
    if (!isAssistantMessage(message) || !message.usage) continue;
    input += message.usage.tokens_input;
    output += message.usage.tokens_output;
  }
  return { input, output };
}

/** Tool results by call id, so a call and its result can be shown as one. */
export function toolResults(messages: Message[]) {
  return new Map(messages.filter(isToolMessage).map((m) => [m.tool_call_id, m]));
}
