/**
 * ChatView - a conversation with an agent or an orchestrator.
 */

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Bot, ChevronDown, Eye, Users } from "lucide-react";
import { ApprovalPanel } from "@/components/chat/approval-panel";
import { Composer } from "@/components/chat/composer";
import { SessionSwitcher } from "@/components/shared/session-switcher";
import { MessageList } from "@/components/chat/message-list";
import { ContextInspector } from "@/components/shared/context-inspector";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  loadChat,
  sendMessages,
  setDraft,
  stopChat,
  takeLastUserTurn,
  totalUsage,
  useChat,
  type ChatState,
} from "@/lib/chat";
import { cn, plural } from "@/lib/utils";
import { apiClient } from "@/services/api";
import type {
  AgentInfo,
  Message,
  OrchestratorInfo,
  SessionInfo,
  ToolApprovalResponse,
} from "@/types";

type ChatEntity = AgentInfo | OrchestratorInfo;

interface ChatViewProps {
  entity: ChatEntity;
  session: SessionInfo | undefined;
  onSessionChange: (session: SessionInfo) => void;
}

/** Short facts shown next to the conversation picker. */
function getFacts(entity: ChatEntity): string[] {
  if (entity.type === "orchestrator") {
    return [entity.orchestrator_type, plural(entity.agents.length, "agent")];
  }
  const facts = [plural(entity.tools.length, "tool")];
  if (entity.model) facts.unshift(entity.model);
  if (entity.memory_type) facts.push(entity.memory_type);
  return facts;
}

function EntityDetails({ entity }: { entity: ChatEntity }) {
  const rows: Array<[string, string[]]> =
    entity.type === "orchestrator"
      ? [
          ["Agents", entity.agents],
          ["Ends when", entity.termination_conditions],
        ]
      : [["Tools", entity.tools]];
  return (
    <dl className="grid gap-x-4 gap-y-2 border-b bg-muted/40 px-4 py-3 text-sm sm:grid-cols-[auto_1fr]">
      {entity.instructions && (
        <>
          <dt className="text-muted-foreground">Instructions</dt>
          <dd className="max-h-40 overflow-y-auto whitespace-pre-wrap font-mono text-xs leading-relaxed">
            {entity.instructions}
          </dd>
        </>
      )}
      {rows.map(([label, values]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="flex flex-wrap gap-1.5">
            {values.length === 0 && "None"}
            {values.map((value) => (
              <Badge key={value} variant="outline" className="font-mono font-normal">
                {value}
              </Badge>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Spoken by screen readers. Tokens are not announced one by one. */
function getAnnouncement(chat: ChatState): string {
  if (chat.isRunning) return chat.activity ?? "Working";
  if (chat.approvals.length > 0) {
    return `Approval needed for ${chat.approvals.map((a) => a.tool_name).join(", ")}`;
  }
  const last = chat.messages[chat.messages.length - 1];
  if (!chat.lastRun || last?.role !== "assistant") return "";
  return `${last.source}: ${last.content.slice(0, 500)}`;
}

/** For controls that disappear when used, which would drop keyboard focus. */
function focusConversation(): void {
  document.querySelector<HTMLElement>('[role="log"]')?.focus();
}

export function ChatView({ entity, session, onSessionChange }: ChatViewProps) {
  const sessionId = session?.id;
  const chat = useChat(sessionId);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [areDetailsOpen, setAreDetailsOpen] = useState(false);

  const name = entity.name || entity.id;
  const exampleTasks = entity.example_tasks ?? [];
  const usage = totalUsage(chat.messages);

  useEffect(() => {
    if (sessionId) loadChat(sessionId).catch((e) => console.warn("Conversation not loaded:", e));
  }, [sessionId]);

  // Pick up the title and message count the server stored for the last run.
  useEffect(() => {
    if (!sessionId || chat.isRunning) return;
    let isCurrent = true;
    apiClient
      .getSessions(entity.id)
      .then((sessions) => {
        const fresh = sessions.find((s) => s.id === sessionId);
        if (fresh && isCurrent) onSessionChange(fresh);
      })
      .catch(() => {}); // the title is not worth an error message
    return () => {
      isCurrent = false;
    };
  }, [sessionId, entity.id, chat.isRunning, onSessionChange]);

  const send = (messages: Message[], approvals?: ToolApprovalResponse[]) => {
    if (!sessionId) return;
    sendMessages({
      entityId: entity.id,
      entityName: name,
      sessionId,
      messages,
      approvals,
      streamTokens: entity.type === "agent",
    });
  };
  const sendText = (content: string) => send([{ role: "user", content, source: "user" }]);

  const emptyState = (
    <EmptyState
      icon={entity.type === "agent" ? Bot : Users}
      title={`Start a conversation with ${name}`}
      className="py-6"
      description={
        entity.type === "orchestrator"
          ? `${entity.agents.join(", ")} will work on your message together.`
          : exampleTasks.length > 0
            ? "Type a message, or start with one of these."
            : "Type a message below."
      }
      action={
        exampleTasks.length > 0 && (
          <ul className="flex max-w-3xl flex-col items-start gap-2">
            {exampleTasks.map((task) => (
              <li key={task}>
                <Button
                  variant="outline"
                  className="h-auto whitespace-normal py-2 text-left font-normal"
                  disabled={!sessionId}
                  onClick={() => sendText(task)}
                >
                  {task}
                </Button>
              </li>
            ))}
          </ul>
        )
      }
    />
  );

  return (
    <div className="flex h-full flex-col">
      <PageHeader title={name} description={entity.description} />

      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2">
        <SessionSwitcher
          key={entity.id}
          entity={entity}
          session={session}
          isEmpty={chat.messages.length === 0 && !chat.isRunning}
          onSessionChange={onSessionChange}
        />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {getFacts(entity).map((fact) => (
            <span key={fact}>{fact}</span>
          ))}
          {usage.input + usage.output > 0 && (
            <span className="flex items-center gap-1" title="Tokens used in this conversation">
              <ArrowUp className="size-3" />
              <span className="sr-only">Tokens in</span>
              {usage.input.toLocaleString()}
              <ArrowDown className="ml-1 size-3" />
              <span className="sr-only">Tokens out</span>
              {usage.output.toLocaleString()}
            </span>
          )}
        </div>
        <div className="ml-auto flex items-center gap-1">
          {chat.messages.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setIsInspectorOpen(true)}>
              <Eye />
              Context
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={areDetailsOpen}
            onClick={() => setAreDetailsOpen(!areDetailsOpen)}
          >
            Details
            <ChevronDown className={cn("transition-transform", areDetailsOpen && "rotate-180")} />
          </Button>
        </div>
      </div>
      {areDetailsOpen && <EntityDetails entity={entity} />}

      <MessageList
        key={sessionId}
        chat={chat}
        onRetry={() => {
          if (!sessionId) return;
          send(takeLastUserTurn(sessionId));
          focusConversation();
        }}
        emptyState={chat.isLoaded ? emptyState : null}
      />
      <div role="status" className="sr-only">
        {getAnnouncement(chat)}
      </div>

      {chat.approvals.length > 0 && !chat.isRunning && (
        <ApprovalPanel
          key={chat.approvals.map((a) => a.request_id).join()}
          requests={chat.approvals}
          onDecide={(responses) => {
            send([], responses);
            focusConversation();
          }}
        />
      )}
      <Composer
        key={`composer-${sessionId}`}
        recipient={name}
        draft={chat.draft}
        onDraftChange={(draft) => sessionId && setDraft(sessionId, draft)}
        onSend={send}
        onStop={() => sessionId && stopChat(sessionId)}
        isRunning={chat.isRunning}
        isDisabled={!sessionId}
      />

      <ContextInspector
        messages={chat.messages}
        isOpen={isInspectorOpen}
        onClose={() => setIsInspectorOpen(false)}
      />
    </div>
  );
}
