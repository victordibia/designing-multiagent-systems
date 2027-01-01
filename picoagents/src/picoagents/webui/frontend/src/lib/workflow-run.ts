/**
 * Workflow run state, keyed by workflow id. See run-store for why it lives
 * outside the page.
 */

import { RunStore, useRunState } from "@/lib/run-store";
import { apiClient } from "@/services/api";
import type { StreamEvent } from "@/types";

const MAX_EVENTS = 500;

export interface StepState {
  status: "running" | "completed" | "failed" | "cancelled";
  output?: unknown;
  error?: string;
  seconds?: number;
}

export interface WorkflowRun {
  status: "idle" | "running" | "completed" | "failed" | "cancelled";
  steps: Record<string, StepState>;
  /** Output of the step that finished last. */
  result?: unknown;
  error?: string;
  /** What is typed in the input form, by field name. */
  values: Record<string, string>;
  events: StreamEvent[];
}

const EMPTY: WorkflowRun = { status: "idle", steps: {}, values: {}, events: [] };

const store = new RunStore<WorkflowRun>(EMPTY);
const controllers = new Map<string, AbortController>();

export function useWorkflowRun(workflowId: string | undefined): WorkflowRun {
  return useRunState(store, workflowId ?? "");
}

export function setValue(workflowId: string, field: string, value: string): void {
  store.update(workflowId, (run) => ({ ...run, values: { ...run.values, [field]: value } }), {
    now: true,
  });
}

export function clearWorkflowEvents(workflowId: string): void {
  store.update(workflowId, (run) => ({ ...run, events: [] }), { now: true });
}

function setStep(run: WorkflowRun, stepId: string, step: StepState): WorkflowRun {
  return { ...run, steps: { ...run.steps, [stepId]: step } };
}

/** Nothing is running once the workflow is over, however it ended. */
function finish(
  run: WorkflowRun,
  status: "failed" | "cancelled",
  error: string | undefined
): WorkflowRun {
  const steps = Object.fromEntries(
    Object.entries(run.steps).map(([id, step]) => [
      id,
      step.status === "running" ? { ...step, status } : step,
    ])
  );
  return { ...run, status, steps, error };
}

function applyEvent(state: WorkflowRun, event: StreamEvent): WorkflowRun {
  const data = event.data;
  const run = { ...state, events: [...state.events.slice(1 - MAX_EVENTS), event] };
  switch (event.type) {
    case "step_started":
      return setStep(run, data.step_id, { status: "running" });
    case "step_completed":
      return {
        ...setStep(run, data.step_id, {
          status: "completed",
          output: data.output_data,
          seconds: data.duration_seconds,
        }),
        result: data.output_data,
      };
    case "step_failed":
      return setStep(run, data.step_id, { status: "failed", error: data.error });
    case "workflow_completed":
      return { ...run, status: "completed" };
    case "workflow_failed":
      return finish(run, "failed", data.error);
    case "workflow_cancelled":
      return finish(run, "cancelled", data.reason);
    case "error":
      return finish(run, "failed", data.message);
    default:
      return run;
  }
}

export async function startWorkflow(workflowId: string, input: unknown): Promise<void> {
  if (store.get(workflowId).status === "running") return;
  const controller = new AbortController();
  controllers.set(workflowId, controller);
  store.update(
    workflowId,
    (run) => ({ ...EMPTY, values: run.values, events: run.events, status: "running" }),
    { now: true }
  );

  let problem: string | undefined = "The connection was lost before the workflow finished.";
  try {
    const stream = apiClient.streamEntityExecution(
      workflowId,
      { input_data: input },
      controller.signal
    );
    for await (const event of stream) {
      store.update(workflowId, (run) => applyEvent(run, event));
    }
  } catch (error) {
    if (controller.signal.aborted) problem = undefined;
    else if (error instanceof Error && error.message) problem = error.message;
  }
  controllers.delete(workflowId);
  store.update(
    workflowId,
    (run) => {
      if (run.status !== "running") return run;
      return finish(run, controller.signal.aborted ? "cancelled" : "failed", problem);
    },
    { now: true }
  );
}

export function stopWorkflow(workflowId: string): void {
  controllers.get(workflowId)?.abort();
}
