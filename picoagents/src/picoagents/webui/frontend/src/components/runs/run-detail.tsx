/**
 * RunDetail — full view of a persisted run: metadata + message trajectory.
 */

import { useState, useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { MessageRenderer } from "@/components/message_renderer/MessageRenderer";
import { evalApiClient } from "@/services/eval-api";
import {
  Clock,
  Cpu,
  Zap,
  Wrench,
  DollarSign,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { navigate } from "@/lib/router";
import { formatDuration, plural } from "@/lib/utils";
import type { Entity } from "@/types";
import type { Run, RunData } from "@/types/eval";
import type { Message } from "@/types/picoagents";

interface RunDetailProps {
  run: Run;
  /** Loaded entities, to offer 'open the agent that produced this'. */
  entities?: Entity[];
}

export function RunDetail({ run, entities = [] }: RunDetailProps) {
  const [runData, setRunData] = useState<RunData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    evalApiClient
      .getRunData(run.id)
      .then((data) => {
        if (!cancelled) setRunData(data);
      })
      .catch((e) => {
        if (!cancelled)
          setError(e instanceof Error ? e.message : "Failed to load");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [run.id]);

  // Orchestrator runs carry messages at the top level; agent runs keep them
  // inside the response's context.
  const messages: Message[] =
    runData?.response?.messages ?? runData?.response?.context?.messages ?? [];

  const producer = entities.find(
    (e) => e.name === run.agent_name || e.id === run.agent_name
  );

  return (
    <div className="p-4 space-y-4">
      {/* Metadata header */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 flex-wrap">
          {producer && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                navigate(`/${producer.type}s/${encodeURIComponent(producer.id)}`)
              }
            >
              Open {producer.type}
            </Button>
          )}
          <Badge variant="outline" className="text-xs">
            {run.run_type}
          </Badge>
          {run.model && (
            <Badge variant="secondary" className="text-xs">
              {run.model}
            </Badge>
          )}
        </div>

        {/* Stats row */}
        <div className="flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {formatDuration(run.duration_ms)}
          </span>
          <span className="flex items-center gap-1">
            <Zap className="h-3 w-3" />
            {run.tokens_input.toLocaleString()} in / {run.tokens_output.toLocaleString()} out
          </span>
          <span className="flex items-center gap-1">
            <Cpu className="h-3 w-3" />
            {plural(run.llm_calls, "model call")}
          </span>
          <span className="flex items-center gap-1">
            <Wrench className="h-3 w-3" />
            {plural(run.tool_calls, "tool call")}
          </span>
          {run.cost_estimate != null && (
            <span className="flex items-center gap-1">
              <DollarSign className="h-3 w-3" />${run.cost_estimate.toFixed(4)}
            </span>
          )}
          {run.trace_id && (
            <span className="flex items-center gap-1">
              <ExternalLink className="h-3 w-3" />
              Trace: {run.trace_id.slice(0, 8)}...
            </span>
          )}
          <span>{new Date(run.created_at).toLocaleString()}</span>
        </div>

        {run.tags && run.tags.length > 0 && (
          <div className="flex gap-1 flex-wrap">
            {run.tags.map((tag) => (
              <Badge key={tag} variant="outline" className="text-xs">
                {tag}
              </Badge>
            ))}
          </div>
        )}
      </div>

      <section className="max-w-4xl space-y-4 border-t pt-4" aria-label="Messages">
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading messages...</p>
        ) : error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : messages.length === 0 ? (
          <p className="text-sm text-muted-foreground">No messages in this run.</p>
        ) : (
          <MessageRenderer messages={messages} />
        )}
      </section>
    </div>
  );
}
