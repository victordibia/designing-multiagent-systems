/**
 * EvalRunDetail — results matrix, progress bar, and per-result drilldown.
 */

import { useState, useEffect, useCallback } from "react";
import { ScoreBadge } from "@/components/shared/status-badge";
import { cn, plural } from "@/lib/utils";
import { evalApiClient } from "@/services/eval-api";
import {
  Clock,
  Zap,
  CheckCircle,
  XCircle,
  ChevronRight,
} from "lucide-react";
import type { EvalRun, EvalResult } from "@/types/eval";

interface EvalRunDetailProps {
  evalRun: EvalRun;
}

export function EvalRunDetail({ evalRun }: EvalRunDetailProps) {
  const [results, setResults] = useState<EvalResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedResult, setExpandedResult] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await evalApiClient.getEvalResults(evalRun.id);
      setResults(data);
    } catch (e) {
      console.error("Failed to load results:", e);
    } finally {
      setLoading(false);
    }
  }, [evalRun.id]);

  useEffect(() => {
    load();
  }, [load]);

  // Results name their task by id. The dataset may be gone, so names are optional.
  const [taskNames, setTaskNames] = useState(new Map<string, string>());
  useEffect(() => {
    evalApiClient
      .getDataset(evalRun.dataset_id)
      .then(({ tasks = [] }) => setTaskNames(new Map(tasks.map((t) => [t.id, t.name]))))
      .catch(() => {});
  }, [evalRun.dataset_id]);

  // Reload when eval run completes
  useEffect(() => {
    if (evalRun.status === "running" || evalRun.status === "pending") {
      const interval = setInterval(load, 3000);
      return () => clearInterval(interval);
    }
  }, [evalRun.status, load]);

  // Compute summary stats
  const avgScore =
    results.length > 0
      ? results.reduce((s, r) => s + r.overall_score, 0) / results.length
      : 0;
  const successCount = results.filter((r) => r.success).length;
  const totalDuration = results.reduce((s, r) => s + r.duration_ms, 0);
  const totalTokens = results.reduce((s, r) => s + r.total_tokens, 0);

  // Group results by target
  const byTarget = new Map<string, EvalResult[]>();
  for (const r of results) {
    const arr = byTarget.get(r.target_name) || [];
    arr.push(r);
    byTarget.set(r.target_name, arr);
  }

  return (
    <div className="p-4 space-y-4">
      {/* Run metadata */}
      <div className="space-y-2">
        {/* Progress bar */}
        {(evalRun.status === "running" || evalRun.status === "pending") && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {evalRun.completed_tasks}/{evalRun.total_tasks} tasks
              </span>
              {evalRun.current_target && (
                <span>Target: {evalRun.current_target}</span>
              )}
              {evalRun.current_task && (
                <span>Task: {evalRun.current_task}</span>
              )}
            </div>
            <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all duration-500"
                style={{
                  width: `${evalRun.total_tasks > 0 ? (evalRun.completed_tasks / evalRun.total_tasks) * 100 : 0}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Summary stats */}
        {results.length > 0 && (
          <div className="flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
            <span className="flex items-center gap-1">
              Avg Score: <ScoreBadge score={avgScore} />
              <span className="text-muted-foreground"> (0-10 scale)</span>
            </span>
            <span className="flex items-center gap-1">
              <CheckCircle className="h-3 w-3 text-success" />
              {successCount}/{results.length} passed
            </span>
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {(totalDuration / 1000).toFixed(1)}s total
            </span>
            <span className="flex items-center gap-1">
              <Zap className="h-3 w-3" />
              {totalTokens.toLocaleString()} tokens
            </span>
            <span>
              Targets: {evalRun.target_names?.join(", ")}
            </span>
          </div>
        )}

        {evalRun.error_message && (
          <p className="text-xs text-destructive bg-destructive/10 p-2 rounded">
            {evalRun.error_message}
          </p>
        )}
      </div>

      {/* Results by target */}
      {loading ? (
        <div className="p-4 text-sm text-muted-foreground text-center">
          Loading results...
        </div>
      ) : results.length === 0 ? (
        <div className="p-4 text-sm text-muted-foreground text-center">
          {evalRun.status === "running" || evalRun.status === "pending"
            ? "Waiting for results..."
            : "No results."}
        </div>
      ) : (
        Array.from(byTarget.entries()).map(([targetName, targetResults]) => (
          <TargetResultsSection
            key={targetName}
            targetName={targetName}
            results={targetResults}
            taskNames={taskNames}
            expandedResult={expandedResult}
            onToggle={(id) =>
              setExpandedResult(expandedResult === id ? null : id)
            }
          />
        ))
      )}
    </div>
  );
}

function TargetResultsSection({
  targetName,
  results,
  taskNames,
  expandedResult,
  onToggle,
}: {
  targetName: string;
  results: EvalResult[];
  taskNames: Map<string, string>;
  expandedResult: string | null;
  onToggle: (id: string) => void;
}) {
  const avgScore =
    results.reduce((s, r) => s + r.overall_score, 0) / results.length;
  const successCount = results.filter((r) => r.success).length;

  return (
    <div className="border rounded-lg">
      <div className="flex items-center gap-2 px-3 py-2 border-b bg-muted/30">
        <h3 className="text-xs font-medium flex-1">{targetName}</h3>
        <ScoreBadge score={avgScore} />
        <span className="text-xs text-muted-foreground">
          {successCount}/{results.length} passed
        </span>
      </div>
      <div className="divide-y">
        {results.map((result) => (
          <ResultRow
            key={result.id}
            result={result}
            taskName={taskNames.get(result.task_id) ?? result.task_id}
            expanded={expandedResult === result.id}
            onToggle={() => onToggle(result.id)}
          />
        ))}
      </div>
    </div>
  );
}

function ResultRow({
  result,
  taskName,
  expanded,
  onToggle,
}: {
  result: EvalResult;
  taskName: string;
  expanded: boolean;
  onToggle: () => void;
}) {
  const dur =
    result.duration_ms >= 1000
      ? `${(result.duration_ms / 1000).toFixed(1)}s`
      : `${result.duration_ms}ms`;
  const judgeFailed = Object.values(result.reasoning ?? {}).some((t) =>
    String(t).startsWith("Judge error")
  );

  return (
    <div>
      <div className="relative flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 hover:bg-accent/60">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={onToggle}
          className="flex min-w-0 flex-1 basis-48 cursor-pointer items-center gap-2 text-left outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
        >
          <ChevronRight
            className={cn(
              "size-3 shrink-0 text-muted-foreground transition-transform",
              expanded && "rotate-90"
            )}
          />
          {result.success ? (
            <CheckCircle aria-label="Passed" className="size-3.5 shrink-0 text-success" />
          ) : (
            <XCircle aria-label="Failed" className="size-3.5 shrink-0 text-destructive" />
          )}
          <span className="truncate text-sm">{taskName}</span>
        </button>
        <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
          {result.run_id && (
            <a
              href={`#/history/${encodeURIComponent(result.run_id)}`}
              className="relative rounded py-1 underline underline-offset-2 hover:text-foreground"
            >
              Trajectory
            </a>
          )}
          {judgeFailed && (
            <span
              className="rounded border border-destructive/40 bg-destructive/10 px-1.5 py-0.5 font-medium text-destructive"
              title="The judge call failed; this score is the neutral placeholder, not a verdict."
            >
              judge failed
            </span>
          )}
          <ScoreBadge score={result.overall_score} />
          <span>{dur}</span>
          <span>{result.total_tokens.toLocaleString()} tokens</span>
        </div>
      </div>

      {expanded && (
        <div className="px-3 py-2 bg-muted/20 border-t space-y-2">
          {/* Dimensions */}
          {result.dimensions &&
            Object.keys(result.dimensions).length > 0 && (
              <div>
                <p className="text-xs font-medium mb-1">Score Dimensions</p>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(result.dimensions).map(([key, val]) => (
                    <div
                      key={key}
                      className="flex items-center gap-1.5 text-xs"
                    >
                      <span className="text-muted-foreground">{key}:</span>
                      <ScoreBadge score={val} />
                    </div>
                  ))}
                </div>
              </div>
            )}

          {/* Reasoning */}
          {result.reasoning &&
            Object.keys(result.reasoning).length > 0 && (
              <div>
                <p className="text-xs font-medium mb-1">Judge Reasoning</p>
                <div className="space-y-1">
                  {Object.entries(result.reasoning).map(([key, text]) => (
                    <div key={key} className="text-xs">
                      <span className="font-medium text-muted-foreground">
                        {key}:
                      </span>{" "}
                      <span>{text}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

          {/* Error */}
          {result.error && (
            <div className="text-xs text-destructive bg-destructive/10 p-2 rounded">
              {result.error}
            </div>
          )}

          {/* Stats */}
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span>{plural(result.iterations, "iteration")}</span>
            <span>{plural(result.tool_calls, "tool call")}</span>
            <span>
              {result.input_tokens.toLocaleString()} in /{" "}
              {result.output_tokens.toLocaleString()} out
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
