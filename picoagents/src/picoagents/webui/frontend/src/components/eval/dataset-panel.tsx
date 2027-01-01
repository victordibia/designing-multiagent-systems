/**
 * DatasetPanel — list, create, and import evaluation datasets.
 */

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { ListRow } from "@/components/shared/list-row";
import { plural } from "@/lib/utils";
import { DatasetDetail } from "@/components/eval/dataset-detail";
import { evalApiClient } from "@/services/eval-api";
import {
  Plus,
  Download,
  Trash2,
  ArrowLeft,
  RefreshCw,
  Database,
} from "lucide-react";
import type { Dataset, BuiltinDataset } from "@/types/eval";

export function DatasetPanel() {
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [builtins, setBuiltins] = useState<BuiltinDataset[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDataset, setSelectedDataset] = useState<Dataset | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Dataset | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showImport, setShowImport] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [ds, bi] = await Promise.all([
        evalApiClient.listDatasets(),
        evalApiClient.listBuiltinDatasets().catch(() => [] as BuiltinDataset[]),
      ]);
      setDatasets(ds);
      setBuiltins(bi);
    } catch (e) {
      console.error("Failed to load datasets:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async (id: string) => {
    try {
      await evalApiClient.deleteDataset(id);
      setDatasets((prev) => prev.filter((d) => d.id !== id));
      if (selectedDataset?.id === id) setSelectedDataset(null);
    } catch (e) {
      console.error("Delete failed:", e);
    }
  };

  const handleImportBuiltin = async (name: string) => {
    try {
      const ds = await evalApiClient.importBuiltinDataset(name);
      setDatasets((prev) => [...prev, ds]);
      setShowImport(false);
    } catch (e) {
      console.error("Import failed:", e);
    }
  };

  // Dataset detail view
  if (selectedDataset) {
    return (
      <div className="flex flex-col h-full">
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSelectedDataset(null);
              load();
            }}
          >
            <ArrowLeft className="h-4 w-4 mr-1" />
            Back
          </Button>
          <span className="text-sm font-medium">{selectedDataset.name}</span>
          <Badge variant="outline" className="text-xs">
            {plural(selectedDataset.task_count, "task")}
          </Badge>
        </div>
        <div className="flex-1 overflow-auto">
          <DatasetDetail
            datasetId={selectedDataset.id}
            onUpdate={() => load()}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <h2 className="text-sm font-semibold">Datasets</h2>
        <div className="ml-auto flex items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowImport(!showImport)}
          >
            <Download className="h-3 w-3 mr-1" />
            Import
          </Button>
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
        {/* Import panel */}
        {showImport && (
          <div className="border-b bg-muted/30 px-4 py-3 space-y-2">
            <p className="text-xs font-medium">Import built-in dataset</p>
            {builtins.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No built-in datasets available.
              </p>
            ) : (
              <div className="space-y-1">
                {builtins.map((b) => (
                  <div
                    key={b.name}
                    className="flex items-center gap-2 p-2 rounded border bg-background"
                  >
                    <Database className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium">{b.name}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {b.description} ({plural(b.task_count, "task")})
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleImportBuiltin(b.name)}
                    >
                      Import
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Create panel */}
        {showCreate && (
          <CreateDatasetForm
            onCreated={(ds) => {
              setDatasets((prev) => [...prev, ds]);
              setShowCreate(false);
            }}
            onCancel={() => setShowCreate(false)}
          />
        )}

        {/* Dataset list */}
        {loading ? (
          <div className="p-4 text-sm text-muted-foreground text-center">
            Loading datasets...
          </div>
        ) : datasets.length === 0 ? (
          <EmptyState
            icon={Database}
            title="No datasets yet"
            description="A dataset is a list of tasks with expected answers. Create one, or import a built-in dataset."
            className="px-4"
          />
        ) : (
          <ul className="divide-y">
            {datasets.map((ds) => (
              <ListRow
                key={ds.id}
                title={ds.name}
                onSelect={() => setSelectedDataset(ds)}
                badges={<Badge variant="outline">{ds.source}</Badge>}
                description={ds.description}
                facts={<span>{plural(ds.task_count, "task")}</span>}
                actions={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label={`Delete ${ds.name}`}
                    title="Delete"
                    onClick={() => setPendingDelete(ds)}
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
        title="Delete dataset?"
        description={`This deletes "${pendingDelete?.name}" and its tasks. Past evaluation runs keep their results.`}
        confirmLabel="Delete"
        onConfirm={() => pendingDelete && handleDelete(pendingDelete.id)}
      />
    </div>
  );
}

function CreateDatasetForm({
  onCreated,
  onCancel,
}: {
  onCreated: (ds: Dataset) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [tasksJson, setTasksJson] = useState("[]");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!name.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      let tasks: Record<string, any>[];
      try {
        tasks = JSON.parse(tasksJson);
      } catch {
        throw new Error("Invalid JSON for tasks");
      }
      const ds = await evalApiClient.createDataset({
        name: name.trim(),
        tasks,
        description,
      });
      onCreated(ds);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Create failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="border-b bg-muted/30 px-4 py-3 space-y-2">
      <p className="text-xs font-medium">Create dataset</p>
      <div className="space-y-1.5">
        <Field label="Name">
<Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="my-eval-dataset"
          />
</Field>
        <Field label="Description">
<Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional description"
          />
</Field>
        <Field label={<>Tasks (JSON array of {`{name, input, expected_output, category}`})</>}>
<Textarea
            value={tasksJson}
            onChange={(e) => setTasksJson(e.target.value)}
            rows={4}
            className="text-xs font-mono"
            placeholder='[{"name": "test", "input": "What is 2+2?", "expected_output": "4"}]'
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
