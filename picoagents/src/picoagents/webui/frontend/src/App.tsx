/**
 * PicoAgents WebUI - app shell.
 *
 * Hash-routed sections in a collapsible sidebar (Build / Observe / Tools),
 * top bar with breadcrumb + debug-dock + theme controls, and a resizable
 * debug rail on entity pages.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Bot, GitBranch, SearchX, Users, WifiOff } from "lucide-react";
import { AppSidebar } from "@/components/shell/app-sidebar";
import { TopBar, type Crumb } from "@/components/shell/top-bar";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SidebarInset, SidebarProvider, useIsMobile } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ChatView } from "@/components/chat/chat-view";
import { WorkflowView } from "@/components/workflow/workflow-view";
import { RunsView } from "@/components/runs/runs-view";
import { EvalView } from "@/components/eval/eval-view";
import { McpView } from "@/components/mcp/mcp-view";
import { OverviewView } from "@/components/overview/overview-view";
import { EntityListView } from "@/components/entities/entity-list-view";
import { ExamplesGallery } from "@/components/shared/examples-gallery";
import { DebugPanel } from "@/components/shared/debug-panel";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorBoundary } from "@/components/error-boundary";
import { clearEvents, loadChat, useChat } from "@/lib/chat";
import { useServerStatus } from "@/lib/server-status";
import { clearWorkflowEvents, useWorkflowRun } from "@/lib/workflow-run";
import { RouterProvider, navigate, useSegments } from "@/lib/router";
import { apiClient } from "@/services/api";
import { mcpApiClient } from "@/services/mcp-api";
import type {
  Entity,
  HealthResponse,
  SessionInfo,
} from "@/types";
import type { McpServerSummary } from "@/types/mcp";

const SECTION_TYPE: Record<string, Entity["type"]> = {
  agents: "agent",
  orchestrators: "orchestrator",
  workflows: "workflow",
};

const SECTION_BLURB: Record<string, string> = {
  agents: "A single agent: one model, its instructions, and the tools it can call.",
  orchestrators: "Several agents coordinated by a pattern - round-robin, AI-selected, or plan-based.",
  workflows: "A deterministic pipeline of steps with a typed input, no model in the loop deciding order.",
};

const SECTION_LABEL: Record<string, string> = {
  overview: "Overview",
  agents: "Agents",
  orchestrators: "Orchestrators",
  workflows: "Workflows",
  gallery: "Examples",
  history: "History",
  evaluation: "Evaluation",
  mcp: "MCP Playground",
};

export default function App() {
  return (
    <RouterProvider>
      <AppShell />
    </RouterProvider>
  );
}

function AppShell() {
  const segs = useSegments();
  const [section, subId] = segs;

  // ---- server capabilities (scanned dir, persistence, mcp) ----
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const refreshHealth = useCallback(() => {
    apiClient.getHealth().then(setHealth).catch(() => setHealth(null));
  }, []);
  useEffect(refreshHealth, [refreshHealth]);

  // ---- entities ----
  const [entities, setEntities] = useState<Entity[]>([]);
  const [entitiesLoading, setEntitiesLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refreshEntities = useCallback(async () => {
    try {
      const list = await apiClient.getEntities();
      setEntities(list);
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Failed to load entities");
    } finally {
      setEntitiesLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshEntities();
  }, [refreshEntities]);

  // ---- mcp servers (sidebar + playground share this list) ----
  const [mcpServers, setMcpServers] = useState<McpServerSummary[]>([]);
  const refreshMcpServers = useCallback(async () => {
    try {
      setMcpServers(await mcpApiClient.listServers());
    } catch {
      setMcpServers([]);
    }
  }, []);
  useEffect(() => {
    refreshMcpServers();
  }, [refreshMcpServers]);

  // ---- sessions (per entity) ----
  const [sessionCache, setSessionCache] = useState<Record<string, SessionInfo>>({});

  // ---- debug panel ----
  // On phones the debug panel is an overlay that starts closed; the docked
  // desktop state is remembered separately.
  const isMobile = useIsMobile();
  const [mobileDebugOpen, setMobileDebugOpen] = useState(false);
  const [debugOpen, setDebugOpen] = useState(
    () => localStorage.getItem("debugPanelOpen") !== "false"
  );
  const [debugWidth, setDebugWidth] = useState(() => {
    const saved = localStorage.getItem("debugPanelWidth");
    return saved ? parseInt(saved, 10) : 320;
  });
  useEffect(() => {
    localStorage.setItem("debugPanelOpen", String(debugOpen));
  }, [debugOpen]);
  useEffect(() => {
    localStorage.setItem("debugPanelWidth", String(debugWidth));
  }, [debugWidth]);

  const resizeBy = (delta: number) =>
    setDebugWidth((width) => Math.max(240, Math.min(window.innerWidth * 0.5, width + delta)));

  // Pointer capture keeps the drag going outside the thin handle.
  const handleResizeDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) resizeBy(-e.movementX);
  };
  const handleResizeKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") resizeBy(16);
    else if (e.key === "ArrowRight") resizeBy(-16);
  };

  // ---- routing ----
  const entityType = SECTION_TYPE[section];
  const selectedEntity =
    entityType && subId ? entities.find((e) => e.type === entityType && e.id === subId) : undefined;
  const isEntityPage = Boolean(selectedEntity);
  const session = selectedEntity && sessionCache[selectedEntity.id];

  const chat = useChat(session?.id);
  const workflowRun = useWorkflowRun(
    selectedEntity?.type === "workflow" ? selectedEntity.id : undefined
  );
  const debugEvents = selectedEntity?.type === "workflow" ? workflowRun.events : chat.events;
  const clearDebugEvents = () => {
    if (selectedEntity?.type === "workflow") clearWorkflowEvents(selectedEntity.id);
    else if (session) clearEvents(session.id);
  };

  // ---- connection ----
  const isServerReachable = useServerStatus(() => {
    refreshHealth();
    refreshEntities();
    refreshMcpServers();
    if (session) loadChat(session.id).catch(() => {});
    setReconnects((count) => count + 1);
  });
  const [reconnects, setReconnects] = useState(0);

  // "/" is the Overview landing page. Section routes list their entities
  // rather than silently redirecting into an arbitrary one.
  useEffect(() => {
    if (!section) navigate("/overview", { replace: true });
  }, [section]);

  // Ensure a session exists for the routed entity
  useEffect(() => {
    if (!selectedEntity || selectedEntity.type === "workflow" || session) return;
    let cancelled = false;
    apiClient
      .getOrCreateSession(selectedEntity.id, selectedEntity.type)
      .then((created) => {
        if (!cancelled) {
          setSessionCache((prev) => ({ ...prev, [selectedEntity.id]: created }));
        }
      })
      .catch((e) => console.error("Failed to load session:", e));
    return () => {
      cancelled = true;
    };
  }, [selectedEntity, session, reconnects]);

  const handleSessionChange = useCallback((next: SessionInfo) => {
    setSessionCache((prev) => ({ ...prev, [next.entity_id]: next }));
  }, []);

  const handleExampleLoaded = useCallback(
    async (entity: Entity) => {
      await refreshEntities();
      const sectionKey = `${entity.type}s`;
      navigate(`/${sectionKey}/${encodeURIComponent(entity.id)}`);
    },
    [refreshEntities]
  );

  const [mcpAddOpen, setMcpAddOpen] = useState(false);
  const [pendingDeleteEntity, setPendingDeleteEntity] = useState<Entity | null>(null);
  const handleDeleteEntity = useCallback(async () => {
    if (!pendingDeleteEntity) return;
    try {
      await apiClient.deleteEntity(pendingDeleteEntity.id);
      if (selectedEntity?.id === pendingDeleteEntity.id) {
        navigate(`/${pendingDeleteEntity.type}s`);
      }
      await refreshEntities();
    } catch (e) {
      console.error("Failed to delete entity:", e);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingDeleteEntity, refreshEntities]);

  // ---- breadcrumbs ----
  const crumbs: Crumb[] = [];
  if (section && SECTION_LABEL[section]) {
    crumbs.push({
      label: SECTION_LABEL[section],
      href: section === "evaluation" ? "/evaluation/runs" : `/${section}`,
    });
    if (selectedEntity) {
      crumbs.push({ label: selectedEntity.name || selectedEntity.id });
    } else if (section === "evaluation" && subId) {
      crumbs.push({ label: subId.charAt(0).toUpperCase() + subId.slice(1) });
    } else if (section === "mcp" && subId) {
      crumbs.push({ label: subId });
    } else if (section === "history" && subId) {
      crumbs.push({ label: subId.slice(0, 12) });
    }
  }

  const pageTitle = [...crumbs].reverse().map((crumb) => crumb.label);
  useEffect(() => {
    document.title = [...pageTitle, "PicoAgents"].join(" - ");
  });

  // ---- content ----
  const renderContent = () => {
    if (entitiesLoading && entityType) {
      return (
        <div className="space-y-3 p-4">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-96" />
          <Skeleton className="h-40 w-full max-w-3xl" />
        </div>
      );
    }

    if (loadError && entityType) {
      return (
        <EmptyState
          icon={SearchX}
          title="Failed to load entities"
          className="px-4"
          description={loadError}
          action={
            <Button variant="outline" size="sm" onClick={refreshEntities}>
              Retry
            </Button>
          }
        />
      );
    }

    if (entityType && subId && !selectedEntity) {
      return (
        <EmptyState
          icon={SearchX}
          title="Not found"
          className="px-4"
          description={`No ${entityType} named "${subId}" is loaded. It may have been removed.`}
          action={
            <Button variant="outline" size="sm" onClick={() => navigate(`/${section}`)}>
              Back to {SECTION_LABEL[section]}
            </Button>
          }
        />
      );
    }

    if (entityType && !subId) {
      const icon = section === "agents" ? Bot : section === "orchestrators" ? Users : GitBranch;
      return (
        <EntityListView
          section={section}
          label={SECTION_LABEL[section]}
          icon={icon}
          description={SECTION_BLURB[section]}
          entities={entities.filter((e) => e.type === entityType)}
          entitiesDir={health?.entities_dir}
        />
      );
    }

    if (selectedEntity?.type === "workflow") {
      return <WorkflowView key={selectedEntity.id} workflow={selectedEntity} />;
    }
    if (selectedEntity) {
      return (
        <ChatView
          key={selectedEntity.id}
          entity={selectedEntity}
          session={session}
          onSessionChange={handleSessionChange}
        />
      );
    }

    switch (section) {
      case "overview":
        return (
          <OverviewView
            entities={entities}
            mcpServers={mcpServers}
            loading={entitiesLoading}
          />
        );
      case "gallery":
        return <ExamplesGallery onExampleLoaded={handleExampleLoaded} />;
      case "history":
        return <RunsView key={reconnects} selectedRunId={subId} entities={entities} />;
      case "evaluation":
        return <EvalView tab={subId || "runs"} />;
      case "mcp":
        return (
          <McpView
            servers={mcpServers}
            selectedServerId={subId}
            onServersChanged={refreshMcpServers}
            addOpen={mcpAddOpen}
            onAddOpenChange={setMcpAddOpen}
          />
        );
      case undefined:
        return null; // about to be redirected to the overview
      default:
        return (
          <EmptyState
            icon={SearchX}
            title="Page not found"
            className="px-4"
            description={`There is nothing at "/${segs.join("/")}".`}
            action={
              <Button variant="outline" size="sm" onClick={() => navigate("/overview")}>
                Go to overview
              </Button>
            }
          />
        );
    }
  };

  const mainRef = useRef<HTMLElement>(null);

  return (
    <SidebarProvider>
      <button
        type="button"
        className="sr-only rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:px-3 focus:py-2"
        onClick={() => mainRef.current?.focus()}
      >
        Skip to content
      </button>
      <AppSidebar
        segments={segs}
        entities={entities}
        mcpServers={mcpServers}
        onDeleteEntity={setPendingDeleteEntity}
        version={health?.version}
        onAddMcpServer={() => {
          navigate("/mcp");
          setMcpAddOpen(true);
        }}
      />
      <SidebarInset>
        <TopBar
          crumbs={crumbs}
          showDebugToggle={isEntityPage}
          debugOpen={isMobile ? mobileDebugOpen : debugOpen}
          onToggleDebug={() =>
            isMobile ? setMobileDebugOpen((o) => !o) : setDebugOpen((o) => !o)
          }
        />
        {!isServerReachable && (
          <div
            role="alert"
            className="flex shrink-0 items-center gap-2 border-b border-warning/40 bg-warning/10 px-4 py-2 text-sm"
          >
            <WifiOff className="size-4 shrink-0 text-warning" />
            The PicoAgents server is not responding. This page reconnects when it is back.
          </div>
        )}
        <div className="relative flex min-h-0 flex-1">
          <main ref={mainRef} tabIndex={-1} className="min-w-0 flex-1 overflow-hidden outline-none">
            <ErrorBoundary key={segs.join("/")}>{renderContent()}</ErrorBoundary>
          </main>
          {isEntityPage && isMobile && mobileDebugOpen && (
            <aside aria-label="Debug panel" className="absolute inset-0 z-20 bg-background">
              <DebugPanel
                events={debugEvents}
                onClear={clearDebugEvents}
                onClose={() => setMobileDebugOpen(false)}
              />
            </aside>
          )}
          {isEntityPage && !isMobile && debugOpen && (
            <aside aria-label="Debug panel" className="flex shrink-0">
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Debug panel width"
                aria-valuenow={Math.round(debugWidth)}
                aria-valuemin={240}
                aria-valuemax={Math.round(window.innerWidth * 0.5)}
                tabIndex={0}
                className="relative w-px shrink-0 cursor-col-resize touch-none bg-border outline-none after:absolute after:inset-y-0 after:-left-1.5 after:w-3 hover:bg-ring focus-visible:bg-ring focus-visible:ring-2 focus-visible:ring-ring"
                onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
                onPointerMove={handleResizeDrag}
                onKeyDown={handleResizeKey}
                title="Drag, or use the arrow keys, to resize"
              />
              <div className="shrink-0" style={{ width: debugWidth }}>
                <DebugPanel
                  events={debugEvents}
                  onClear={clearDebugEvents}
                  onClose={() => setDebugOpen(false)}
                />
              </div>
            </aside>
          )}
        </div>
        <ConfirmDialog
          open={pendingDeleteEntity !== null}
          onOpenChange={(open) => !open && setPendingDeleteEntity(null)}
          title="Remove entity?"
          description={`This removes "${pendingDeleteEntity?.name || pendingDeleteEntity?.id}" from the registry.`}
          confirmLabel="Remove"
          onConfirm={handleDeleteEntity}
        />
      </SidebarInset>
    </SidebarProvider>
  );
}
