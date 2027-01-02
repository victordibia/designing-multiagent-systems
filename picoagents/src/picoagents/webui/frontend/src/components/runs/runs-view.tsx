/**
 * RunsView (History) - persisted execution records with filters.
 * A run is one recorded execution of an agent, orchestrator, or eval task.
 * Detail is routed: /history/:runId.
 */

import { useCallback, useEffect, useState } from "react";
import { History, RefreshCw, Search, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { ListRow } from "@/components/shared/list-row";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { RunDetail } from "@/components/runs/run-detail";
import { navigate } from "@/lib/router";
import { formatDuration, plural } from "@/lib/utils";
import { evalApiClient } from "@/services/eval-api";
import type { Entity } from "@/types";
import type { Run } from "@/types/eval";

type RunTypeFilter = "all" | "agent" | "orchestrator" | "eval_task";

interface RunsViewProps {
  /** Routed run id for the detail page (undefined = list). */
  selectedRunId?: string;
  /** Loaded entities, so a run can link back to what produced it. */
  entities?: Entity[];
}

export function RunsView({ selectedRunId, entities = [] }: RunsViewProps) {
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<RunTypeFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [pendingDelete, setPendingDelete] = useState<Run | null>(null);

  const loadRuns = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, any> = { limit: 100 };
      if (filter !== "all") params.run_type = filter;
      setRuns(await evalApiClient.listRuns(params));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load history");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    loadRuns();
  }, [loadRuns]);

  const handleDelete = async (run: Run) => {
    try {
      await evalApiClient.deleteRun(run.id);
      setRuns((prev) => prev.filter((r) => r.id !== run.id));
      if (selectedRunId === run.id) navigate("/history");
    } catch (e) {
      console.error("Delete failed:", e);
    }
  };

  const filteredRuns = runs.filter((r) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      r.agent_name.toLowerCase().includes(q) ||
      r.task_input?.toLowerCase().includes(q) ||
      r.model?.toLowerCase().includes(q)
    );
  });

  // Detail page (routed). The run may not be in the loaded page (limit 100),
  // or the user deep-linked - fall back to fetching it directly.
  const [fetchedRun, setFetchedRun] = useState<Run | null>(null);
  const listedRun = selectedRunId ? runs.find((r) => r.id === selectedRunId) : undefined;
  useEffect(() => {
    setFetchedRun(null);
    if (selectedRunId && !listedRun) {
      evalApiClient
        .getRun(selectedRunId)
        .then(setFetchedRun)
        .catch(() => setFetchedRun(null));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRunId, listedRun?.id]);
  const selectedRun = listedRun ?? fetchedRun ?? undefined;
  if (selectedRunId) {
    return (
      <div className="flex h-full flex-col">
        <PageHeader
          title={
            selectedRun ? (
              <>
                {selectedRun.agent_name}
                <StatusBadge status={selectedRun.status} />
              </>
            ) : (
              "Run"
            )
          }
          description="One recorded execution."
        />
        <div className="min-h-0 flex-1 overflow-y-auto">
          {selectedRun ? (
            <RunDetail run={selectedRun} entities={entities} />
          ) : loading ? (
            <div className="space-y-3 p-4">
              <Skeleton className="h-6 w-64" />
              <Skeleton className="h-32 w-full max-w-3xl" />
            </div>
          ) : (
            <EmptyState
              icon={History}
              title="Run not found"
            className="px-4"
              description="It may have been deleted."
              action={
                <Button variant="outline" size="sm" onClick={() => navigate("/history")}>
                  Back to history
                </Button>
              }
            />
          )}
        </div>
      </div>
    );
  }

  // List page
  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="History"
        description="Recorded executions of agents, orchestrators, and evaluation tasks."
        actions={
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={loadRuns}
            aria-label="Refresh"
            title="Refresh"
          >
            <RefreshCw />
          </Button>
        }
      />

      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2">
        <SegmentedControl
          label="Kind of run"
          value={filter}
          onValueChange={setFilter}
          options={[
            { value: "all", label: "All" },
            { value: "agent", label: "Agents" },
            { value: "orchestrator", label: "Orchestrators" },
            { value: "eval_task", label: "Evaluation tasks" },
          ]}
        />
        <div className="relative min-w-48 flex-1 sm:ml-auto sm:max-w-64">
          <Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search history..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search history"
            className="h-8 pl-7"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <div className="space-y-2 p-4">
            {[...Array(5)].map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : error ? (
          <EmptyState
            icon={History}
            title="Failed to load history"
            className="px-4"
            description={error}
            action={
              <Button variant="outline" size="sm" onClick={loadRuns}>
                Retry
              </Button>
            }
          />
        ) : filteredRuns.length === 0 ? (
          <EmptyState
            icon={History}
            title={runs.length === 0 ? "No recorded executions yet" : "No matches"}
            className="px-4"
            description={
              runs.length === 0
                ? "Every agent and orchestrator execution is recorded here. Open an agent and send it a task, then come back."
                : `No runs match "${searchQuery}"${filter !== "all" ? ` in ${filter}` : ""}.`
            }
            action={
              runs.length === 0 ? (
                <Button size="sm" onClick={() => navigate("/agents")}>
                  Open an agent
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearchQuery("");
                    setFilter("all");
                  }}
                >
                  Clear search and filters
                </Button>
              )
            }
          />
        ) : (
          <ul className="divide-y">
            {filteredRuns.map((run) => (
              <RunRow
                key={run.id}
                run={run}
                onDelete={() => setPendingDelete(run)}
              />
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title="Delete run?"
        description={`This permanently deletes the recorded execution of "${pendingDelete?.agent_name}".`}
        confirmLabel="Delete"
        onConfirm={() => pendingDelete && handleDelete(pendingDelete)}
      />
    </div>
  );
}

function RunRow({ run, onDelete }: { run: Run; onDelete: () => void }) {
  const totalTokens = run.tokens_input + run.tokens_output;
  return (
    <ListRow
      title={run.agent_name}
      to={`/history/${encodeURIComponent(run.id)}`}
      badges={
        <>
          <Badge variant="outline">
            {run.run_type === "eval_task" ? "evaluation" : run.run_type}
          </Badge>
          <StatusBadge status={run.status} />
        </>
      }
      description={run.task_input}
      facts={
        <>
          {run.model && <span className="max-w-32 truncate">{run.model}</span>}
          <span>{formatDuration(run.duration_ms)}</span>
          <span>{plural(totalTokens, "token")}</span>
          <span>{plural(run.llm_calls, "model call")}</span>
          <time dateTime={run.created_at} title={new Date(run.created_at).toLocaleString()}>
            {formatTimeAgo(run.created_at)}
          </time>
        </>
      }
      actions={
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          onClick={onDelete}
          aria-label={`Delete run of ${run.agent_name}`}
          title="Delete"
        >
          <Trash2 />
        </Button>
      }
    />
  );
}

function formatTimeAgo(dateStr: string): string {
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diffMs = now - then;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}
