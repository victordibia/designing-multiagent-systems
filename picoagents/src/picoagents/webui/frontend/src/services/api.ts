/**
 * API client for PicoAgents WebUI backend
 * Handles entities, streaming, and session management
 */

import type {
  Entity,
  HealthResponse,
  RunEntityRequest,
  SessionConversation,
  SessionInfo,
  StreamEvent,
} from "@/types";

/** The server that served this page, except under `yarn dev`, where the page
 *  comes from Vite and the API from a PicoAgents server on its default port. */
export const API_BASE_URL: string =
  import.meta.env.VITE_API_BASE_URL ?? (import.meta.env.DEV ? "http://localhost:8080" : "");

/** An error answer from the server, with the reason it gave. */
export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function toApiError(response: Response): Promise<ApiError> {
  let detail: unknown;
  try {
    detail = (await response.json()).detail;
  } catch {
    // Not JSON: fall back to the status line.
  }
  const message =
    typeof detail === "string" ? detail : `${response.status} ${response.statusText}`.trim();
  return new ApiError(message, response.status);
}

export const SERVER_UNREACHABLE = "picoagents:unreachable";

/** fetch that turns a failed connection into a readable error and announces
 *  it, so the app can show that the server is gone and watch for its return. */
export async function serverFetch(url: string, options?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, options);
  } catch (error) {
    if (options?.signal?.aborted) throw error;
    window.dispatchEvent(new Event(SERVER_UNREACHABLE));
    throw new Error("The PicoAgents server is not responding.");
  }
}

class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string = API_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;

    const response = await serverFetch(url, {
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
      ...options,
    });

    if (!response.ok) {
      throw await toApiError(response);
    }

    return response.json();
  }

  /** Server state the UI needs to explain itself: scanned dir, capabilities. */
  async getHealth(): Promise<HealthResponse> {
    return this.request<HealthResponse>("/api/health");
  }

  // Entity discovery - unified endpoint
  async getEntities(): Promise<Entity[]> {
    return this.request<Entity[]>("/api/entities");
  }


  async deleteEntity(entityId: string): Promise<{ status: string; entity_id: string; message: string }> {
    return this.request(`/api/entities/${encodeURIComponent(entityId)}`, {
      method: "DELETE",
    });
  }

  // Add example from GitHub
  async addExample(request: {
    example_id: string;
    github_path: string;
  }): Promise<Entity> {
    return this.request<Entity>("/api/entities/add", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  // Session management
  async getSessions(entityId?: string): Promise<SessionInfo[]> {
    const params = entityId ? `?entity_id=${encodeURIComponent(entityId)}` : "";
    return this.request<SessionInfo[]>(`/api/sessions${params}`);
  }

  /**
   * Get or create a session for an entity.
   * Fetches existing sessions, returns most recent if found, creates new if none exist.
   */
  async getOrCreateSession(entityId: string, entityType: string = "agent"): Promise<SessionInfo> {
    const sessions = await this.getSessions(entityId);
    if (sessions.length > 0) {
      // Return most recent session (already sorted by last_activity)
      return sessions[0];
    }
    // No sessions exist - create one
    return this.createSession(entityId, entityType);
  }

  async createSession(entityId: string, entityType: string = "agent"): Promise<SessionInfo> {
    return this.request<SessionInfo>("/api/sessions", {
      method: "POST",
      body: JSON.stringify({ entity_id: entityId, entity_type: entityType }),
    });
  }


  async getSessionMessages(sessionId: string): Promise<SessionConversation> {
    return this.request(`/api/sessions/${sessionId}/messages`);
  }

  async deleteSession(sessionId: string): Promise<{ status: string; session_id: string }> {
    return this.request(`/api/sessions/${sessionId}`, {
      method: "DELETE",
    });
  }

  // Entity execution - streaming
  async *streamEntityExecution(
    entityId: string,
    request: RunEntityRequest,
    abortSignal?: AbortSignal
  ): AsyncGenerator<StreamEvent, void, unknown> {
    const endpoint = `/api/entities/${encodeURIComponent(entityId)}/run/stream`;

    const response = await serverFetch(`${this.baseUrl}${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify(request),
      signal: abortSignal, // Allow cancellation via AbortController
    });

    if (!response.ok) {
      throw await toApiError(response);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error("Response body is not readable");
    }

    const decoder = new TextDecoder();
    let buffer = "";

    try {
      while (true) {
        const { done, value } = await reader.read();

        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });

        // Parse SSE events
        const lines = buffer.split("\n");
        buffer = lines.pop() || ""; // Keep incomplete line in buffer

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const wrappedEvent = JSON.parse(line.slice(6));

              // Backend sends: {session_id, timestamp, event: <actual_event>}
              // We need to unwrap and normalize the event
              const innerEvent = wrappedEvent.event;

              // Determine event type and normalize
              let normalizedEvent: StreamEvent;

              if (innerEvent.role) {
                // It's a message
                normalizedEvent = {
                  type: "message",
                  data: innerEvent,
                  session_id: wrappedEvent.session_id,
                  timestamp: wrappedEvent.timestamp,
                };
              } else if (innerEvent.content !== undefined && innerEvent.is_complete !== undefined) {
                // It's a ChatCompletionChunk (token streaming)
                normalizedEvent = {
                  type: "token_chunk",
                  data: innerEvent,
                  session_id: wrappedEvent.session_id,
                  timestamp: wrappedEvent.timestamp,
                };
              } else if (innerEvent.event_type) {
                // It's an agent event
                normalizedEvent = {
                  type: innerEvent.event_type,
                  data: innerEvent,
                  session_id: wrappedEvent.session_id,
                  timestamp: wrappedEvent.timestamp,
                };
              } else if (innerEvent.messages && innerEvent.usage) {
                // It's an agent response (final result)
                normalizedEvent = {
                  type: "complete",
                  data: innerEvent,
                  session_id: wrappedEvent.session_id,
                  timestamp: wrappedEvent.timestamp,
                };
              } else {
                // Unknown type, pass through
                normalizedEvent = {
                  type: "unknown",
                  data: innerEvent,
                  session_id: wrappedEvent.session_id,
                  timestamp: wrappedEvent.timestamp,
                };
              }

              yield normalizedEvent;
            } catch (e) {
              console.error("Failed to parse SSE event:", e);
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

}

// Export singleton instance
export const apiClient = new ApiClient();
export { ApiClient };