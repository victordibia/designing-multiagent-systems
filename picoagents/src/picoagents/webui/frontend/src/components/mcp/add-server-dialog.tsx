/**
 * AddServerDialog - register an MCP server (stdio or streamable HTTP),
 * with one-click presets for the lab servers.
 */

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { FlaskConical } from "lucide-react";
import { mcpApiClient } from "@/services/mcp-api";
import type { AddServerPayload, McpPreset } from "@/types/mcp";

interface AddServerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdded: (serverId: string) => void;
}

export function AddServerDialog({ open, onOpenChange, onAdded }: AddServerDialogProps) {
  const [transport, setTransport] = useState<"stdio" | "streamable-http">("stdio");
  const [serverId, setServerId] = useState("");
  const [command, setCommand] = useState("");
  const [argsText, setArgsText] = useState("");
  const [url, setUrl] = useState("");
  const [headersText, setHeadersText] = useState("");
  const [presets, setPresets] = useState<McpPreset[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      mcpApiClient.getPresets().then(setPresets).catch(() => setPresets([]));
      setError(null);
    }
  }, [open]);

  const submit = async (payload: AddServerPayload) => {
    setSubmitting(true);
    setError(null);
    try {
      await mcpApiClient.addServer(payload);
      onOpenChange(false);
      onAdded(payload.server_id);
      setServerId("");
      setCommand("");
      setArgsText("");
      setUrl("");
      setHeadersText("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  };

  const submitForm = () => {
    if (!serverId.trim()) {
      setError("Server id is required");
      return;
    }
    if (transport === "stdio") {
      submit({
        server_id: serverId.trim(),
        transport: "stdio",
        command: command.trim(),
        args: argsText.trim() ? argsText.trim().split(/\s+/) : [],
      });
    } else {
      let headers: Record<string, string> | undefined;
      if (headersText.trim()) {
        try {
          headers = JSON.parse(headersText);
        } catch {
          setError("Headers must be valid JSON");
          return;
        }
      }
      submit({ server_id: serverId.trim(), transport, url: url.trim(), headers });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader onClose={() => onOpenChange(false)}>
        <DialogTitle>Add MCP server</DialogTitle>
      </DialogHeader>
      <DialogContent className="space-y-4 p-4">
        {presets.length > 0 && (
          <div className="space-y-1.5">
            <h3 className="text-xs font-medium">Lab presets</h3>
            <div className="grid gap-1.5">
              {presets.map((preset) => (
                <button
                  key={preset.server_id}
                  type="button"
                  className="flex min-w-0 items-start gap-2 rounded border border-border px-2 py-1.5 text-left text-xs outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
                  disabled={submitting}
                  onClick={() =>
                    submit({
                      server_id: preset.server_id,
                      transport: preset.transport,
                      command: preset.command,
                      args: preset.args,
                      url: preset.url,
                      headers: preset.headers,
                    })
                  }
                >
                  <FlaskConical className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="font-mono font-medium">{preset.server_id}</span>{" "}
                    <span className="text-muted-foreground">{preset.description}</span>
                    {preset.note && (
                      <span className="mt-0.5 block font-mono text-xs text-warning [overflow-wrap:anywhere]">
                        {preset.note}
                      </span>
                    )}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <form
          noValidate
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            submitForm();
          }}
        >
          <SegmentedControl
            label="Transport"
            value={transport}
            onValueChange={setTransport}
            options={[
              { value: "stdio", label: "Command (stdio)" },
              { value: "streamable-http", label: "URL (streamable HTTP)" },
            ]}
          />

          <Field label="Server id">
<Input
              className="h-8 text-xs"
              data-autofocus
              placeholder="my-server"
              value={serverId}
              onChange={(e) => setServerId(e.target.value)}
            />
</Field>

          {transport === "stdio" ? (
            <>
              <Field label="Command">
<Input
                  className="h-8 text-xs font-mono"
                  placeholder="python"
                  value={command}
                  onChange={(e) => setCommand(e.target.value)}
                />
</Field>
              <Field label="Arguments (space-separated)">
<Input
                  className="h-8 text-xs font-mono"
                  placeholder="path/to/server.py"
                  value={argsText}
                  onChange={(e) => setArgsText(e.target.value)}
                />
</Field>
            </>
          ) : (
            <>
              <Field label="URL">
<Input
                  className="h-8 text-xs font-mono"
                  placeholder="http://localhost:8000/mcp"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                />
</Field>
              <Field label="Headers (JSON, optional)">
<Input
                  className="h-8 text-xs font-mono"
                  placeholder='{"Authorization": "Bearer ..."}'
                  value={headersText}
                  onChange={(e) => setHeadersText(e.target.value)}
                />
</Field>
            </>
          )}

          {error && <p role="alert" className="text-xs text-destructive">{error}</p>}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={submitting}>
              Add server
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
