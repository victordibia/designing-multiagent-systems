/**
 * ContextInspector - what the model is sent at each point of a conversation,
 * and which kind of message takes up the room.
 */

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { totalUsage } from "@/lib/chat";
import { cn, plural } from "@/lib/utils";
import type { Message } from "@/types";
import { isAssistantMessage } from "@/types";

interface ContextInspectorProps {
  messages: Message[];
  isOpen: boolean;
  onClose: () => void;
}

const ROLES = [
  { role: "user", label: "User", color: "bg-info" },
  { role: "assistant", label: "Assistant", color: "bg-success" },
  { role: "tool", label: "Tool results", color: "bg-warning" },
] as const;

const PREVIEW_LENGTH = 300;

/** Rough: about four characters per token. */
function estimateTokens(message: Message): number {
  const toolCalls = isAssistantMessage(message) ? message.tool_calls : undefined;
  const text = message.content + (toolCalls?.length ? JSON.stringify(toolCalls) : "");
  return Math.ceil(text.length / 4);
}

function MessageItem({ message, index }: { message: Message; index: number }) {
  const role = ROLES.find((r) => r.role === message.role);
  const usage = isAssistantMessage(message) ? message.usage : undefined;
  const toolCalls = isAssistantMessage(message) ? message.tool_calls : undefined;
  return (
    <li className="space-y-1 px-3 py-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <span className={cn("size-2 rounded-full", role?.color ?? "bg-muted-foreground")} />
        <span className="font-medium text-foreground">
          {index + 1}. {role?.label ?? message.role}
        </span>
        {toolCalls?.map((call) => (
          <Badge key={call.call_id} variant="outline" className="font-mono font-normal">
            {call.tool_name}
          </Badge>
        ))}
        <span className="ml-auto tabular-nums">
          about {plural(estimateTokens(message), "token")}
          {usage &&
            `, billed ${usage.tokens_input.toLocaleString()} in and ${usage.tokens_output.toLocaleString()} out`}
        </span>
      </div>
      {message.content && (
        <p className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">
          {message.content.slice(0, PREVIEW_LENGTH)}
          {message.content.length > PREVIEW_LENGTH && "..."}
        </p>
      )}
    </li>
  );
}

function Inspector({ messages }: { messages: Message[] }) {
  const [count, setCount] = useState(messages.length);
  const visible = messages.slice(0, count);
  const tokensOf = (list: Message[]) => list.reduce((sum, m) => sum + estimateTokens(m), 0);
  const total = tokensOf(visible);
  const usage = totalUsage(visible);

  return (
    <>
      <div className="space-y-2">
        <div className="flex flex-wrap justify-between gap-x-4 text-sm">
          <span>
            After message {count} of {messages.length}
          </span>
          <span className="tabular-nums text-muted-foreground">
            about {plural(total, "token")} in context
          </span>
        </div>
        {messages.length > 1 && (
          <Slider
            aria-label="Messages in the context"
            value={[count]}
            onValueChange={([value]) => setCount(value)}
            min={1}
            max={messages.length}
          />
        )}
      </div>

      <div className="space-y-2">
        <div className="flex h-2 gap-px overflow-hidden rounded-full bg-muted">
          {ROLES.map(({ role, color }) => (
            <div
              key={role}
              className={color}
              style={{
                width: `${(tokensOf(visible.filter((m) => m.role === role)) / (total || 1)) * 100}%`,
              }}
            />
          ))}
        </div>
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
          {ROLES.map(({ role, label, color }) => {
            const ofRole = visible.filter((m) => m.role === role);
            return (
              <div key={role} className="flex items-center gap-1.5">
                <dt className="flex items-center gap-1.5">
                  <span className={cn("size-2 rounded-full", color)} />
                  {label}
                </dt>
                <dd className="tabular-nums text-muted-foreground">
                  {plural(ofRole.length, "message")}, about {plural(tokensOf(ofRole), "token")}
                </dd>
              </div>
            );
          })}
        </dl>
        <p className="text-xs text-muted-foreground">
          Estimated from text length; the system prompt and tool definitions are not counted. The
          model reported {plural(usage.input, "input token")} and{" "}
          {plural(usage.output, "output token")} over these messages. Every call sends the context
          again, so input adds up faster than the conversation grows.
        </p>
      </div>

      <ol className="divide-y rounded-md border">
        {visible.map((message, index) => (
          <MessageItem key={index} message={message} index={index} />
        ))}
      </ol>
    </>
  );
}

export function ContextInspector({ messages, isOpen, onClose }: ContextInspectorProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onClose} size="xl">
      <DialogHeader onClose={onClose}>
        <DialogTitle>Context inspector</DialogTitle>
      </DialogHeader>
      <DialogContent className="space-y-5 p-4">
        <Inspector messages={messages} />
      </DialogContent>
    </Dialog>
  );
}
