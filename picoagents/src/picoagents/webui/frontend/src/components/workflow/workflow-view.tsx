/**
 * WorkflowView - input form, steps with their outputs, and the result.
 */

import { useState } from "react";
import { ChevronRight, Play, Square } from "lucide-react";
import { Failure } from "@/components/shared/failure";
import { JsonBlock } from "@/components/shared/json-block";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { getFields, parseInput, type Field } from "@/components/workflow/workflow-input";
import {
  setValue,
  startWorkflow,
  stopWorkflow,
  useWorkflowRun,
  type StepState,
} from "@/lib/workflow-run";
import { cn, plural } from "@/lib/utils";
import type { WorkflowInfo } from "@/types";

/** Used when the workflow does not describe its input. */
const RAW_INPUT: Field = {
  name: "input",
  kind: "json",
  isRequired: true,
  description: "This workflow has no input schema, so enter the whole input as JSON.",
  choices: [],
  defaultText: "{}",
};

interface FieldInputProps {
  field: Field;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}

function FieldInput({ field, value, error, onChange }: FieldInputProps) {
  const id = `workflow-${field.name}`;
  const shared = {
    id,
    value,
    required: field.isRequired,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error || field.description ? `${id}-help` : undefined,
  };
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {field.name}
        {!field.isRequired && (
          <span className="font-normal text-muted-foreground">(optional)</span>
        )}
      </Label>
      {field.choices.length > 0 ? (
        <NativeSelect {...shared} onChange={(e) => onChange(e.target.value)}>
          <option value="">{field.isRequired ? "Choose..." : "Not set"}</option>
          {field.choices.map((choice) => (
            <option key={choice}>{choice}</option>
          ))}
        </NativeSelect>
      ) : field.kind === "json" ? (
        <Textarea
          {...shared}
          rows={3}
          className="font-mono"
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <Input
          {...shared}
          inputMode={field.kind === "text" ? undefined : "decimal"}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {(error || field.description) && (
        <p
          id={`${id}-help`}
          className={cn("text-xs", error ? "text-destructive" : "text-muted-foreground")}
        >
          {error ?? field.description}
        </p>
      )}
    </div>
  );
}

function StepRow({ name, step }: { name: string; step?: StepState }) {
  const hasBody = step?.output !== undefined || step?.error;
  const summary = (
    <>
      <span className="min-w-0 flex-1 truncate font-mono text-xs">{name}</span>
      {step?.seconds !== undefined && (
        <span className="text-xs text-muted-foreground">{step.seconds.toFixed(1)}s</span>
      )}
      <StatusBadge status={step?.status ?? "not run"} />
    </>
  );
  if (!hasBody) {
    return <li className="flex items-center gap-3 py-2 pl-9 pr-3">{summary}</li>;
  }
  return (
    <li>
      <details className="group" open={step.status === "failed"}>
        <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-2 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-3 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
          {summary}
        </summary>
        <div className="px-3 pb-3 pl-9">
          <JsonBlock
            value={step.error ?? step.output}
            className={cn("max-h-64 whitespace-pre-wrap", step.error && "text-destructive")}
          />
        </div>
      </details>
    </li>
  );
}

export function WorkflowView({ workflow }: { workflow: WorkflowInfo }) {
  const run = useWorkflowRun(workflow.id);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const isRunning = run.status === "running";

  const schema = workflow.input_schema;
  const fields = schema ? getFields(schema) : [RAW_INPUT];

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isRunning) return;
    const parsed = parseInput(fields, run.values);
    setErrors(parsed.errors);
    if (Object.keys(parsed.errors).length > 0) return;
    startWorkflow(workflow.id, schema ? parsed.input : parsed.input[RAW_INPUT.name]);
  };

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title={workflow.name || workflow.id}
        description={workflow.description || plural(workflow.steps.length, "step")}
      />
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="max-w-3xl space-y-6">
          <form noValidate onSubmit={handleSubmit} className="space-y-4">
            <h2 className="text-sm font-semibold">Input</h2>
            {fields.length === 0 && (
              <p className="text-sm text-muted-foreground">This workflow takes no input.</p>
            )}
            {fields.map((field) => (
              <FieldInput
                key={field.name}
                field={field}
                value={run.values[field.name] ?? field.defaultText}
                error={errors[field.name]}
                onChange={(value) => setValue(workflow.id, field.name, value)}
              />
            ))}
            {isRunning ? (
              <Button
                key="stop"
                type="button"
                variant="outline"
                onClick={() => stopWorkflow(workflow.id)}
              >
                <Square className="size-3.5 fill-current" />
                Stop
              </Button>
            ) : (
              <Button key="run" type="submit">
                <Play />
                Run workflow
              </Button>
            )}
          </form>

          <section className="space-y-3" aria-labelledby="workflow-steps">
            <div className="flex items-center gap-2">
              <h2 id="workflow-steps" className="text-sm font-semibold">
                Steps
              </h2>
              <span role="status">
                {run.status !== "idle" && <StatusBadge status={run.status} />}
              </span>
            </div>
            <ol className="divide-y rounded-md border">
              {workflow.steps.map((stepId) => (
                <StepRow
                  // Remounted when its state changes, so a failure opens itself.
                  key={`${stepId}-${run.steps[stepId]?.status}`}
                  name={stepId}
                  step={run.steps[stepId]}
                />
              ))}
            </ol>
          </section>

          {run.status === "failed" && run.error && (
            <div role="alert">
              <Failure title="Workflow failed">{run.error}</Failure>
            </div>
          )}

          {run.status === "completed" && run.result !== undefined && (
            <section className="space-y-2" aria-labelledby="workflow-result">
              <h2 id="workflow-result" className="text-sm font-semibold">
                Result
              </h2>
              <JsonBlock value={run.result} className="max-h-96 whitespace-pre-wrap" />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
