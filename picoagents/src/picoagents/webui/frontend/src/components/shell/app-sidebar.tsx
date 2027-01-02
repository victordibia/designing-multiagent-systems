/**
 * AppSidebar - global navigation.
 *
 * Build: Agents / Orchestrators / Workflows with their entities as sub-items
 * (replaces the old header entity dropdown). Observe: History, Evaluation.
 * Tools: MCP Playground with configured servers as sub-items.
 */

import {
  Bot,
  BookOpen,
  Cable,
  FlaskConical,
  GitBranch,
  History,
  LayoutDashboard,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuLabel,
  SidebarMenuSub,
  SidebarMenuSubButton,
  useSidebar,
} from "@/components/ui/sidebar";
import { Link } from "@/lib/router";
import { cn } from "@/lib/utils";
import type { Entity } from "@/types";
import type { McpServerSummary } from "@/types/mcp";

interface AppSidebarProps {
  segments: string[];
  entities: Entity[];
  mcpServers: McpServerSummary[];
  /** Called for entities that can be removed (gallery/memory sourced). */
  onDeleteEntity?: (entity: Entity) => void;
  /** Open the MCP add-server dialog from anywhere in the app. */
  onAddMcpServer?: () => void;
  /** picoagents version serving this UI. */
  version?: string;
}

/** Small button on a sidebar row: revealed on hover, always shown on touch
 *  screens, and reachable from the keyboard. */
const ROW_ACTION =
  "absolute flex size-6 items-center justify-center rounded text-muted-foreground opacity-0 outline-none transition-opacity focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-sidebar-ring pointer-coarse:opacity-100";

interface EntitySectionSpec {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  type: "agent" | "orchestrator" | "workflow";
}

const ENTITY_SECTIONS: EntitySectionSpec[] = [
  { key: "agents", label: "Agents", icon: Bot, type: "agent" },
  { key: "orchestrators", label: "Orchestrators", icon: Users, type: "orchestrator" },
  { key: "workflows", label: "Workflows", icon: GitBranch, type: "workflow" },
];

export function AppSidebar({
  segments,
  entities,
  mcpServers,
  onDeleteEntity,
  onAddMcpServer,
  version,
}: AppSidebarProps) {
  const { open } = useSidebar();
  const [section, selectedId] = segments;

  return (
    <Sidebar>
      <SidebarHeader className={cn(!open && "justify-center px-0")}>
        <Link
          to="/overview"
          aria-label="PicoAgents overview"
          className="flex items-center gap-2 rounded-md text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Bot className="size-4" />
          </span>
          {open && <span>PicoAgents</span>}
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={section === "overview"}
                tooltip="Overview"
                to="/overview"
              >
                <LayoutDashboard className="size-4 shrink-0" />
                <SidebarMenuLabel>Overview</SidebarMenuLabel>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Build</SidebarGroupLabel>
          <SidebarMenu>
            {ENTITY_SECTIONS.map((spec) => {
              const sectionEntities = entities.filter((e) => e.type === spec.type);
              const isActive = section === spec.key && !selectedId;
              return (
                <SidebarMenuItem key={spec.key}>
                  <SidebarMenuButton
                    isActive={isActive}
                    tooltip={spec.label}
                    to={`/${spec.key}`}
                  >
                    <spec.icon className="size-4 shrink-0" />
                    <SidebarMenuLabel>{spec.label}</SidebarMenuLabel>
                    {open && sectionEntities.length > 0 && (
                      <span className="ml-auto text-xs text-muted-foreground">
                        {sectionEntities.length}
                      </span>
                    )}
                  </SidebarMenuButton>
                  {sectionEntities.length > 0 && (
                    <SidebarMenuSub>
                      {sectionEntities.map((entity) => {
                        const canDelete =
                          onDeleteEntity &&
                          ["memory", "github"].includes(entity.source);
                        return (
                          <li key={entity.id} className="group/entity relative">
                            <SidebarMenuSubButton
                              isActive={section === spec.key && selectedId === entity.id}
                              className={cn(canDelete && "pr-8")}
                              to={`/${spec.key}/${encodeURIComponent(entity.id)}`}
                            >
                              <span className="truncate font-mono">
                                {entity.name || entity.id}
                              </span>
                            </SidebarMenuSubButton>
                            {canDelete && (
                              <button
                                className={cn(ROW_ACTION, "right-0.5 top-0.5 hover:text-destructive group-hover/entity:opacity-100")}
                                aria-label={`Remove ${entity.name || entity.id}`}
                                title="Remove"
                                onClick={() => onDeleteEntity(entity)}
                              >
                                <Trash2 className="size-3" />
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </SidebarMenuSub>
                  )}
                </SidebarMenuItem>
              );
            })}
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={section === "gallery"}
                tooltip="Examples"
                to="/gallery"
              >
                <BookOpen className="size-4 shrink-0" />
                <SidebarMenuLabel>Examples</SidebarMenuLabel>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Observe</SidebarGroupLabel>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={section === "history"}
                tooltip="History"
                to="/history"
              >
                <History className="size-4 shrink-0" />
                <SidebarMenuLabel>History</SidebarMenuLabel>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={section === "evaluation"}
                tooltip="Evaluation"
                to="/evaluation/runs"
              >
                <FlaskConical className="size-4 shrink-0" />
                <SidebarMenuLabel>Evaluation</SidebarMenuLabel>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Tools</SidebarGroupLabel>
          <SidebarMenu>
            <SidebarMenuItem className="group/mcp">
              <SidebarMenuButton
                isActive={section === "mcp" && !selectedId}
                tooltip="MCP Playground"
                to="/mcp"
              >
                <Cable className="size-4 shrink-0" />
                <SidebarMenuLabel>MCP Playground</SidebarMenuLabel>
              </SidebarMenuButton>
              {open && onAddMcpServer && (
                <button
                  type="button"
                  aria-label="Add MCP server"
                  title="Add MCP server"
                  className={cn(ROW_ACTION, "right-0.5 top-1 hover:text-sidebar-foreground group-hover/mcp:opacity-100")}
                  onClick={onAddMcpServer}
                >
                  <Plus className="size-3.5" />
                </button>
              )}
              {mcpServers.length > 0 && (
                <SidebarMenuSub>
                  {mcpServers.map((server) => (
                    <li key={server.server_id}>
                      <SidebarMenuSubButton
                        isActive={section === "mcp" && selectedId === server.server_id}
                        to={`/mcp/${encodeURIComponent(server.server_id)}`}
                      >
                        <span
                          className={cn(
                            "size-1.5 shrink-0 rounded-full",
                            server.status === "connected"
                              ? "bg-success"
                              : "bg-sidebar-foreground/30"
                          )}
                        />
                        <span className="sr-only">{server.status}: </span>
                        <span className="truncate font-mono">{server.server_id}</span>
                      </SidebarMenuSubButton>
                    </li>
                  ))}
                </SidebarMenuSub>
              )}
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      {open && version && (
        <SidebarFooter>
          <span className="px-2 text-xs text-muted-foreground">
            picoagents {version}
          </span>
        </SidebarFooter>
      )}
    </Sidebar>
  );
}
