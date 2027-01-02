/**
 * TargetPanel — list and create evaluation target configurations.
 */

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ListRow } from "@/components/shared/list-row";
import { evalApiClient } from "@/services/eval-api";
import { Plus, Trash2, RefreshCw, Target } from "lucide-react";
import type { TargetConfig } from "@/types/eval";

export function TargetPanel() {
  const [targets, setTargets] = useState<TargetConfig[]>([]);
  const [pendingDelete, setPendingDelete] = useState<TargetConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await evalApiClient.listTargets();
      setTargets(data);
    } catch (e) {
      console.error("Failed to load targets:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async (id: string) => {
    try {
      await evalApiClient.deleteTarget(id);
      setTargets((prev) => prev.filter((t) => t.id !== id));
    } catch (e) {
      console.error("Delete failed:", e);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <h2 className="text-sm font-semibold">Targets</h2>
        <div className="ml-auto flex items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowCreate(!showCreate)}
          >
            <Plus className="h-3 w-3 mr-1" />
            Create
          </Button>
          <Button variant="ghost" size="icon" className="size-8" aria-label="Refresh" title="Refresh" onClick={load}>
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {/* Create form */}
        {showCreate && (
          <CreateTargetForm
            onCreated={(t) => {
              setTargets((prev) => [...prev, t]);
              setShowCreate(false);
            }}
            onCancel={() => setShowCreate(false)}
          />
        )}

        {/* Target list */}
        {loading ? (
          <div className="p-4 text-sm text-muted-foreground text-center">
            Loading targets...
          </div>
        ) : targets.length === 0 ? (
          <EmptyState
            icon={Target}
            title="No targets yet"
            description="A target is an agent configuration to score: a model, a system prompt and its tools."
            className="px-4"
          />
        ) : (
          <ul className="divide-y">
            {targets.map((target) => (
              <ListRow
                key={target.id}
                title={target.name}
                badges={<Badge variant="outline">{target.target_type}</Badge>}
                description={target.description}
                facts={
                  target.config && (
                    <span className="font-mono">
                      {target.config.model_name ?? target.config.model}
                    </span>
                  )
                }
                actions={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label={`Delete ${target.name}`}
                    title="Delete"
                    onClick={() => setPendingDelete(target)}
                  >
                    <Trash2 />
                  </Button>
                }
              />
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title="Delete target?"
        description={`This removes the evaluation target "${pendingDelete?.name}". Past evaluation runs keep their results.`}
        confirmLabel="Delete"
        onConfirm={() => pendingDelete && handleDelete(pendingDelete.id)}
      />
    </div>
  );
}

function CreateTargetForm({
  onCreated,
  onCancel,
}: {
  onCreated: (t: TargetConfig) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [configJson, setConfigJson] = useState(
    '{\n  "model_provider": "openai",\n  "model_name": "gpt-6-luna",\n  "system_prompt": "You are a helpful assistant."\n}'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!name.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      let config: Record<string, any> | undefined;
      if (configJson.trim()) {
        try {
          config = JSON.parse(configJson);
        } catch {
          throw new Error("Invalid JSON for config");
        }
      }
      const t = await evalApiClient.createTarget({
        name: name.trim(),
        target_type: "picoagent",
        config,
        description,
      });
      onCreated(t);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Create failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="border-b bg-muted/30 px-4 py-3 space-y-2">
      <p className="text-xs font-medium">Create target configuration</p>
      <div className="space-y-1.5">
        <Field label="Name">
<Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="gpt-6-baseline"
          />
</Field>
        <Field label="Description">
<Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Baseline agent with default settings"
          />
</Field>
        <Field label="Agent Config (JSON)">
<Textarea
            value={configJson}
            onChange={(e) => setConfigJson(e.target.value)}
            rows={5}
            className="text-xs font-mono"
          />
</Field>
        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        <div className="flex gap-1">
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={submitting || !name.trim()}
          >
            {submitting ? "Creating..." : "Create"}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onCancel}
          >
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}
