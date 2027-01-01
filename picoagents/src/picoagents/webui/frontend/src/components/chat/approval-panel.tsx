/**
 * ApprovalPanel - tool calls waiting for a decision.
 *
 * The run resumes once every call has one: the model expects all the results
 * of a turn together.
 */

import { useState } from "react";
import { Check, ShieldQuestion, X } from "lucide-react";
import { JsonBlock } from "@/components/shared/json-block";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ToolApprovalRequest, ToolApprovalResponse } from "@/types";

interface ApprovalPanelProps {
  requests: ToolApprovalRequest[];
  onDecide: (responses: ToolApprovalResponse[]) => void;
}

export function ApprovalPanel({ requests, onDecide }: ApprovalPanelProps) {
  const [decisions, setDecisions] = useState<Record<string, ToolApprovalResponse>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const decide = (request: ToolApprovalRequest, approved: boolean) => {
    const reason = reasons[request.request_id]?.trim();
    const next = {
      ...decisions,
      [request.request_id]: {
        request_id: request.request_id,
        tool_call_id: request.tool_call_id,
        approved,
        reason: reason || (approved ? undefined : "User rejected"),
      },
    };
    setDecisions(next);
    if (requests.every((r) => next[r.request_id])) {
      onDecide(requests.map((r) => next[r.request_id]));
    }
  };

  const undo = (request: ToolApprovalRequest) => {
    const next = { ...decisions };
    delete next[request.request_id];
    setDecisions(next);
  };

  return (
    <section
      aria-label="Approval needed"
      className="max-h-[45vh] shrink-0 space-y-3 overflow-y-auto border-t border-warning/40 bg-warning/10 px-4 py-3"
    >
      <div className="flex items-center gap-2 text-sm font-medium">
        <ShieldQuestion className="size-4 shrink-0 text-warning" />
        {requests.length === 1
          ? "The agent wants to run a tool"
          : `The agent wants to run ${requests.length} tools. Decide on each to continue.`}
      </div>
      {requests.map((request) => {
        const decision = decisions[request.request_id];
        return (
          <div key={request.request_id} className="max-w-4xl space-y-2 rounded-md border bg-card p-3">
            <div className="font-mono text-xs font-medium">{request.tool_name}</div>
            <JsonBlock value={request.parameters} className="max-h-40 whitespace-pre-wrap" />
            {decision ? (
              <div className="flex items-center gap-2">
                <StatusBadge status={decision.approved ? "approved" : "rejected"} />
                <Button variant="ghost" size="sm" onClick={() => undo(request)}>
                  Change
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => decide(request, true)}
                  aria-label={`Approve ${request.tool_name}`}
                >
                  <Check className="size-3.5" />
                  Approve
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => decide(request, false)}
                  aria-label={`Reject ${request.tool_name}`}
                >
                  <X className="size-3.5" />
                  Reject
                </Button>
                <Input
                  aria-label={`Reason for rejecting ${request.tool_name}`}
                  placeholder="Reason for rejecting (optional)"
                  className="h-8 min-w-40 flex-1"
                  value={reasons[request.request_id] ?? ""}
                  onChange={(e) =>
                    setReasons({ ...reasons, [request.request_id]: e.target.value })
                  }
                />
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
