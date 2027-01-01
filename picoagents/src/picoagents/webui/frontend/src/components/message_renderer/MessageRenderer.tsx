/**
 * MessageRenderer - messages as the reader sees them: user text in a bubble,
 * replies as Markdown, and each tool call together with its result.
 * Used by the chat and by the History page.
 */

import { memo, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Bot } from "lucide-react";
import { AttachmentView } from "@/components/chat/attachment-view";
import { ToolCard } from "@/components/chat/tool-card";
import { Failure } from "@/components/shared/failure";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { ContentRenderer } from "@/components/message_renderer/ContentRenderer";
import type { AssistantMessage, Message, ToolApprovalRequest } from "@/types";
import { isAssistantMessage, isMultiModalMessage, isToolMessage } from "@/types";

const LONG_USER_TEXT = 1600;

function UserMessageRow({ message }: { message: Message }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const isLong = message.content.length > LONG_USER_TEXT;
  const text =
    isLong && !isExpanded ? `${message.content.slice(0, LONG_USER_TEXT)}...` : message.content;
  return (
    <div className="flex flex-col items-end gap-1">
      <h2 className="sr-only">You said</h2>
      <div className="max-w-[85%] space-y-2 rounded-lg bg-secondary px-3 py-2 text-sm text-secondary-foreground">
        {isMultiModalMessage(message) && <AttachmentView message={message} />}
        {text && <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</div>}
      </div>
      {isLong && (
        <Button variant="ghost" size="sm" onClick={() => setIsExpanded(!isExpanded)}>
          {isExpanded ? "Show less" : "Show all"}
        </Button>
      )}
    </div>
  );
}

/** An agent reports a failed model call as an assistant message with this
 *  opening and no usage. Show it as a failure, not as something it said. */
const FAILURE_PREFIX = "I encountered an error: ";

function getFailure(message: Message): string | null {
  const isFailure =
    isAssistantMessage(message) && !message.usage && message.content.startsWith(FAILURE_PREFIX);
  return isFailure ? message.content.slice(FAILURE_PREFIX.length) : null;
}

function MessageFooter({ message }: { message: AssistantMessage }) {
  return (
    <div className="-ml-1.5 flex items-center gap-2 text-xs text-muted-foreground">
      <CopyButton text={message.content} label="Copy reply" />
      {message.usage && (
        <span className="flex items-center gap-1" title="Tokens in and out for this model call">
          <ArrowUp className="size-3" />
          <span className="sr-only">Tokens in</span>
          {message.usage.tokens_input.toLocaleString()}
          <ArrowDown className="ml-1 size-3" />
          <span className="sr-only">Tokens out</span>
          {message.usage.tokens_output.toLocaleString()}
        </span>
      )}
    </div>
  );
}

interface MessageRendererProps {
  messages: Message[];
  /** Index of the message still receiving tokens. */
  streamingIndex?: number | null;
  approvals?: ToolApprovalRequest[];
  isRunning?: boolean;
}

export const MessageRenderer = memo(function MessageRenderer({
  messages,
  streamingIndex = null,
  approvals = [],
  isRunning = false,
}: MessageRendererProps) {
  const results = useMemo(
    () => new Map(messages.filter(isToolMessage).map((m) => [m.tool_call_id, m])),
    [messages]
  );
  const calledIds = useMemo(
    () =>
      new Set(
        messages
          .filter(isAssistantMessage)
          .flatMap((m) => m.tool_calls?.map((call) => call.call_id) ?? [])
      ),
    [messages]
  );
  const awaiting = new Set(approvals.map((request) => request.tool_call_id));

  let speaker: string | null = null;
  return (
    <>
      {messages.map((message, index) => {
        if (message.role === "user") {
          speaker = null;
          return <UserMessageRow key={index} message={message} />;
        }
        if (isToolMessage(message)) {
          return calledIds.has(message.tool_call_id) ? null : <ToolCard key={index} result={message} />;
        }
        const isNewSpeaker = speaker !== message.source;
        speaker = message.source;
        const isStreaming = streamingIndex === index;
        const failure = getFailure(message);
        return (
          <div key={index} className="space-y-2">
            {isNewSpeaker && (
              <h2 className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Bot className="size-4" />
                {message.source}
              </h2>
            )}
            {isMultiModalMessage(message) && <AttachmentView message={message} />}
            {failure && <Failure title="Model call failed">{failure}</Failure>}
            {message.content && !failure && (
              <div className="text-sm leading-relaxed">
                <ContentRenderer>{message.content}</ContentRenderer>
              </div>
            )}
            {isAssistantMessage(message) &&
              message.tool_calls?.map((call) => (
                <ToolCard
                  key={call.call_id}
                  call={call}
                  result={results.get(call.call_id)}
                  isAwaitingApproval={awaiting.has(call.call_id)}
                  isRunning={isRunning}
                />
              ))}
            {isAssistantMessage(message) && message.content && !isStreaming && !failure && (
              <MessageFooter message={message} />
            )}
          </div>
        );
      })}
    </>
  );
});
