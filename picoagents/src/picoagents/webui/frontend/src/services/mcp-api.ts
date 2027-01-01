/**
 * API client for the MCP playground. Mirrors _mcp_router.py.
 */

import { API_BASE_URL, serverFetch, toApiError } from "@/services/api";
import type {
  AddServerPayload,
  McpCallResult,
  McpEvent,
  McpPendingInput,
  McpPreset,
  McpServerInfo,
  McpServerSummary,
  McpSpecSupport,
  McpToolInfo,
  McpWireFrame,
} from "@/types/mcp";

class McpApiClient {
  private baseUrl: string;

  constructor(baseUrl: string = API_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const response = await serverFetch(`${this.baseUrl}${endpoint}`, {
      headers: { "Content-Type": "application/json", ...options.headers },
      ...options,
    });
    if (!response.ok) {
      throw await toApiError(response);
    }
    return response.json();
  }

  getSpecSupport(): Promise<McpSpecSupport> {
    return this.request("/api/mcp/support");
  }

  getPresets(): Promise<McpPreset[]> {
    return this.request("/api/mcp/presets");
  }

  listServers(): Promise<McpServerSummary[]> {
    return this.request("/api/mcp/servers");
  }

  addServer(payload: AddServerPayload): Promise<McpServerSummary> {
    return this.request("/api/mcp/servers", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  removeServer(serverId: string): Promise<{ status: string }> {
    return this.request(`/api/mcp/servers/${serverId}`, { method: "DELETE" });
  }

  connect(serverId: string): Promise<McpServerInfo> {
    return this.request(`/api/mcp/servers/${serverId}/connect`, { method: "POST" });
  }

  disconnect(serverId: string): Promise<{ status: string }> {
    return this.request(`/api/mcp/servers/${serverId}/disconnect`, { method: "POST" });
  }

  getCapabilities(serverId: string): Promise<McpServerInfo> {
    return this.request(`/api/mcp/servers/${serverId}/capabilities`);
  }

  listTools(serverId: string): Promise<McpToolInfo[]> {
    return this.request(`/api/mcp/servers/${serverId}/tools`);
  }



  callTool(serverId: string, toolName: string, args: Record<string, any>): Promise<McpCallResult> {
    return this.request(`/api/mcp/servers/${serverId}/tools/${toolName}/call`, {
      method: "POST",
      body: JSON.stringify({ arguments: args }),
    });
  }

  /** MCP Apps: the HTML for a tool's ui:// resource. */
  readApp(serverId: string, uri: string): Promise<{ uri: string; html: string }> {
    return this.request(
      `/api/mcp/servers/${serverId}/app?uri=${encodeURIComponent(uri)}`
    );
  }

  getPendingInputs(): Promise<McpPendingInput[]> {
    return this.request("/api/mcp/inputs");
  }

  replyInput(
    inputId: string,
    action: string,
    content: Record<string, any> | null
  ): Promise<{ status: string }> {
    return this.request(`/api/mcp/inputs/${inputId}/reply`, {
      method: "POST",
      body: JSON.stringify({ action, content }),
    });
  }

  getWireFrames(serverId: string): Promise<McpWireFrame[]> {
    return this.request(`/api/mcp/servers/${serverId}/wire`);
  }

  /** Subscribe to the playground SSE stream. Returns an unsubscribe fn. */
  subscribeEvents(onEvent: (event: McpEvent) => void, onError?: () => void): () => void {
    const source = new EventSource(`${this.baseUrl}/api/mcp/events`);
    source.onmessage = (message) => {
      try {
        onEvent(JSON.parse(message.data));
      } catch {
        // ignore malformed events
      }
    };
    if (onError) source.onerror = onError;
    return () => source.close();
  }
}

export const mcpApiClient = new McpApiClient();
