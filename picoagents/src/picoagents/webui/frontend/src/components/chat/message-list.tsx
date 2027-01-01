/**
 * MessageList - the scrolling conversation.
 *
 * Follows new output only while the reader is at the bottom; scrolling up
 * stops that until they come back down.
 */

import { useEffect } from "react";
import { ArrowDown } from "lucide-react";
import { MessageRenderer } from "@/components/message_renderer/MessageRenderer";
import { Failure } from "@/components/shared/failure";
import { Button } from "@/components/ui/button";
import type { ChatState } from "@/lib/chat";
import { useStickToBottom } from "@/lib/use-stick-to-bottom";
import type { LastRun } from "@/types";

const NOTICES: Record<string, string> = {
  cancelled: "Stopped.",
  disconnected: "The connection was lost before the run finished.",
  forgotten:
    "The server restarted and no longer remembers this conversation. Your next message starts it again.",
  max_iterations: "Stopped: the agent reached its limit of model calls for one run.",
  length: "The reply was cut off at the model's output limit.",
  content_filter: "The model's content filter stopped this reply.",
};

const IS_FAILURE = new Set(["error", "disconnected"]);

function RunNotice({ run, onRetry }: { run: LastRun; onRetry?: () => void }) {
  const text = NOTICES[run.finish_reason] ?? run.detail;
  if (!IS_FAILURE.has(run.finish_reason)) {
    return text ? <p className="text-xs text-muted-foreground">{text}</p> : null;
  }
  return (
    <>
      {text && <Failure>{text}</Failure>}
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </>
  );
}

interface MessageListProps {
  chat: ChatState;
  onRetry: () => void;
  /** Shown when there is nothing to list yet. */
  emptyState: React.ReactNode;
}

export function MessageList({ chat, onRetry, emptyState }: MessageListProps) {
  const { messages, lastRun: run } = chat;

  const isEmpty = messages.length === 0 && !chat.isRunning && !run;
  const { ref, onScroll, isAtBottom, scrollToBottom } = useStickToBottom(isEmpty ? null : chat);
  const isWaiting = chat.isRunning && chat.streamingIndex === null;

  // Sending a message means the reader wants to see the answer.
  useEffect(() => {
    if (chat.isRunning) scrollToBottom();
  }, [chat.isRunning, scrollToBottom]);

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={ref}
        onScroll={onScroll}
        tabIndex={0}
        role="log"
        aria-label="Conversation"
        aria-live="off"
        className="h-full overflow-y-auto p-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        {isEmpty ? (
          emptyState
        ) : (
          <div className="max-w-4xl space-y-4">
            <MessageRenderer
              messages={messages}
              streamingIndex={chat.streamingIndex}
              approvals={chat.approvals}
              isRunning={chat.isRunning}
            />
            {isWaiting && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className="size-2 animate-pulse rounded-full bg-info" />
                {chat.activity ?? "Thinking"}
              </p>
            )}
            {run && !chat.isRunning && (
              <RunNotice run={run} onRetry={chat.approvals.length === 0 ? onRetry : undefined} />
            )}
          </div>
        )}
      </div>
      {!isAtBottom && !isEmpty && (
        <Button
          variant="outline"
          size="icon"
          className="absolute bottom-3 left-1/2 size-8 -translate-x-1/2 rounded-full bg-background shadow-md dark:bg-secondary"
          aria-label="Jump to latest"
          title="Jump to latest"
          onClick={scrollToBottom}
        >
          <ArrowDown />
        </Button>
      )}
    </div>
  );
}
