/**
 * DebugPanel - the events a run streams, as the server sends them.
 */

import { useMemo } from "react";
import { Bug, ChevronRight, X } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { JsonBlock } from "@/components/shared/json-block";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useStickToBottom } from "@/lib/use-stick-to-bottom";
import { cn, plural } from "@/lib/utils";
import type { StreamEvent } from "@/types";

interface DebugPanelProps {
  events: StreamEvent[];
  onClear: () => void;
  onClose: () => void;
}

interface EventRow {
  type: string;
  timestamp: string;
  /** More than one only for tokens, which are shown as a single row. */
  events: StreamEvent[];
}

/** Hundreds of token events would bury everything else. */
function groupTokens(events: StreamEvent[]): EventRow[] {
  const rows: EventRow[] = [];
  for (const event of events) {
    const last = rows[rows.length - 1];
    if (event.type === "token_chunk" && last?.type === "token_chunk") {
      last.events.push(event);
    } else {
      rows.push({ type: event.type, timestamp: event.timestamp, events: [event] });
    }
  }
  return rows;
}

function describe({ type, events }: EventRow): string {
  const data = events[0].data ?? {};
  switch (type) {
    case "token_chunk":
      return plural(events.length, "chunk");
    case "message":
      return `${data.source}: ${data.content}`;
    case "tool_call":
      return data.tool_name;
    case "tool_call_response":
      return data.result?.success === false ? `failed: ${data.result.error}` : "ok";
    case "tool_approval":
      return data.approval_request?.tool_name;
    case "agent_selection":
      return data.selected_agent;
    case "agent_execution_start":
      return data.executing_agent;
    case "orchestration_start":
      return data.pattern;
    case "complete":
      return data.finish_reason ?? data.stop_message?.content;
    case "error":
    case "fatal_error":
      return data.error_message ?? data.message;
    default:
      return data.step_id ?? data.error ?? "";
  }
}

const isProblem = (type: string) => /error|failed/.test(type);

function EventItem({ row }: { row: EventRow }) {
  const body =
    row.type === "token_chunk"
      ? row.events.map((event) => event.data.content).join("")
      : row.events[0].data;
  const detail = describe(row);
  return (
    <li>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-1.5 text-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-3 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
          <span
            title={row.type}
            className={cn("min-w-0 shrink-0 truncate font-mono font-medium", !detail && "flex-1", isProblem(row.type) && "text-destructive")}
          >
            {row.type}
          </span>
          {detail && <span className="min-w-0 flex-1 truncate text-muted-foreground">{detail}</span>}
          <time className="shrink-0 tabular-nums text-muted-foreground">
            {new Date(row.timestamp).toLocaleTimeString([], { hour12: false })}
          </time>
        </summary>
        <div className="px-3 pb-2">
          <JsonBlock value={body} className="max-h-80 whitespace-pre-wrap" />
        </div>
      </details>
    </li>
  );
}

function EventCounts({ events }: { events: StreamEvent[] }) {
  const counts = new Map<string, number>();
  for (const { type } of events) counts.set(type, (counts.get(type) ?? 0) + 1);
  return (
    <dl className="divide-y text-xs">
      {[...counts].map(([type, count]) => (
        <div key={type} className="flex justify-between px-3 py-1.5">
          <dt className="font-mono">{type}</dt>
          <dd className="tabular-nums text-muted-foreground">{count}</dd>
        </div>
      ))}
    </dl>
  );
}

export function DebugPanel({ events, onClear, onClose }: DebugPanelProps) {
  const rows = useMemo(() => groupTokens(events), [events]);
  const { ref, onScroll } = useStickToBottom(events);

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2">
        <h2 className="text-sm font-semibold">Debug</h2>
        <span className="text-xs text-muted-foreground">{plural(events.length, "event")}</span>
        <div className="ml-auto flex items-center">
          {events.length > 0 && (
            <Button variant="ghost" size="sm" onClick={onClear}>
              Clear
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label="Close debug panel"
            title="Close"
            onClick={onClose}
          >
            <X />
          </Button>
        </div>
      </div>
      {events.length === 0 ? (
        <EmptyState
          icon={Bug}
          title="No events yet"
          description="Model calls, tool calls and messages appear here during a run."
          className="px-3 py-6"
        />
      ) : (
        <Tabs defaultValue="events" className="flex min-h-0 flex-1 flex-col">
          <TabsList className="mx-3 my-2 grid shrink-0 grid-cols-2">
            <TabsTrigger value="events">Events</TabsTrigger>
            <TabsTrigger value="summary">Summary</TabsTrigger>
          </TabsList>
          <TabsContent
            value="events"
            ref={ref}
            onScroll={onScroll}
            className="mt-0 min-h-0 flex-1 overflow-y-auto"
          >
            <ol className="divide-y border-t">
              {rows.map((row, index) => (
                <EventItem key={index} row={row} />
              ))}
            </ol>
          </TabsContent>
          <TabsContent value="summary" className="mt-0 min-h-0 flex-1 overflow-y-auto border-t">
            <EventCounts events={events} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
