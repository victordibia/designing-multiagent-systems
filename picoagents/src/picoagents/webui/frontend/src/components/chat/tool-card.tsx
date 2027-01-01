/**
 * ToolCard - one tool call with its arguments, state and result.
 */

import { useId, useState } from "react";
import { ChevronRight, Wrench } from "lucide-react";
import { JsonBlock } from "@/components/shared/json-block";
import { StatusBadge } from "@/components/shared/status-badge";
import { cn } from "@/lib/utils";
import type { ToolCallRequest, ToolMessage } from "@/types";

interface ToolCardProps {
  /** Missing when only the result is known (agents inside an orchestrator). */
  call?: ToolCallRequest;
  result?: ToolMessage;
  isAwaitingApproval?: boolean;
  isRunning?: boolean;
}

function getStatus({ result, isAwaitingApproval, isRunning }: ToolCardProps): string {
  if (result?.success) return "completed";
  if (result) return /denied|not run/i.test(result.error ?? "") ? "rejected" : "failed";
  if (isAwaitingApproval) return "needs approval";
  return isRunning ? "running" : "no result";
}

export function ToolCard(props: ToolCardProps) {
  const { call, result } = props;
  const status = getStatus(props);
  const [isToggled, setIsToggled] = useState<boolean | null>(null);
  // A failure is what the reader came to see, so it starts open.
  const isOpen = isToggled ?? status === "failed";
  const bodyId = useId();
  const hasArguments = call && Object.keys(call.parameters ?? {}).length > 0;

  return (
    <div className="max-w-2xl overflow-hidden rounded-md border bg-card text-sm">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={bodyId}
        onClick={() => setIsToggled(!isOpen)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <Wrench className="size-4 shrink-0 text-muted-foreground" />
        <span className="shrink-0 font-mono text-xs font-medium">
          {call?.tool_name ?? result?.tool_name}
        </span>
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
          {hasArguments && !isOpen && JSON.stringify(call.parameters)}
        </span>
        <StatusBadge status={status} className="shrink-0" />
        <ChevronRight
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform",
            isOpen && "rotate-90"
          )}
        />
      </button>
      {isOpen && (
        <div id={bodyId} className="space-y-3 border-t p-3">
          {call && (
            <div className="space-y-1">
              <div className="text-xs font-medium text-muted-foreground">Arguments</div>
              <JsonBlock value={call.parameters} className="max-h-64 whitespace-pre-wrap" />
            </div>
          )}
          {result && (
            <div className="space-y-1">
              <div className="text-xs font-medium text-muted-foreground">
                {result.success ? "Result" : "Error"}
              </div>
              <JsonBlock
                value={result.error || result.content || "(empty)"}
                className={cn(
                  "max-h-64 whitespace-pre-wrap",
                  !result.success && "text-destructive"
                )}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
