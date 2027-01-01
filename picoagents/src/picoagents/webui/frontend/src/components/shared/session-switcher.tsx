/**
 * SessionSwitcher - pick, start or delete a conversation with an entity.
 */

import { useState } from "react";
import { Check, ChevronDown, MessageSquare, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { stopChat } from "@/lib/chat";
import { apiClient } from "@/services/api";
import { plural } from "@/lib/utils";
import type { Entity, SessionInfo } from "@/types";

interface SessionSwitcherProps {
  entity: Entity;
  session: SessionInfo | undefined;
  /** Nothing has been sent yet, so there is nothing to leave or delete. */
  isEmpty: boolean;
  onSessionChange: (session: SessionInfo) => void;
}

const titleOf = (session: SessionInfo | undefined) => session?.title || "New conversation";

export function SessionSwitcher({
  entity,
  session,
  isEmpty,
  onSessionChange,
}: SessionSwitcherProps) {
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const attempt = async (action: () => Promise<void>) => {
    try {
      setError(null);
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
  };

  const loadSessions = () =>
    attempt(async () => setSessions(await apiClient.getSessions(entity.id)));

  const startNew = () =>
    attempt(async () => {
      onSessionChange(await apiClient.createSession(entity.id, entity.type));
      // The button is disabled in an empty conversation, so move on to the input.
      window.setTimeout(() => document.querySelector("textarea")?.focus());
    });

  const deleteCurrent = () =>
    attempt(async () => {
      if (!session) return;
      stopChat(session.id);
      await apiClient.deleteSession(session.id);
      onSessionChange(await apiClient.getOrCreateSession(entity.id, entity.type));
    });

  return (
    <div className="flex min-w-0 items-center gap-1">
      <DropdownMenu onOpenChange={(isOpen) => isOpen && loadSessions()}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="min-w-0 shrink">
            <MessageSquare className="text-muted-foreground" />
            <span className="sr-only">Conversation: </span>
            <span className="max-w-56 truncate">{titleOf(session)}</span>
            <ChevronDown className="text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-80 w-80 max-w-[90vw]">
          {sessions.map((item) => (
            <DropdownMenuItem key={item.id} onSelect={() => onSessionChange(item)}>
              <Check className={item.id === session?.id ? "" : "invisible"} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{titleOf(item)}</span>
                <span className="block text-xs text-muted-foreground">
                  {plural(item.message_count, "message")} &middot;{" "}
                  {new Date(item.last_activity).toLocaleString([], {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </span>
              </span>
              {item.id === session?.id && <span className="sr-only">(current)</span>}
            </DropdownMenuItem>
          ))}
          {sessions.length === 0 && (
            <div className="px-2 py-3 text-sm text-muted-foreground">No conversations yet</div>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        variant="ghost"
        size="icon"
        className="size-8"
        onClick={startNew}
        disabled={isEmpty}
        aria-label="New conversation"
        title="New conversation"
      >
        <Plus />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-8"
        onClick={() => setIsDeleteOpen(true)}
        disabled={isEmpty}
        aria-label="Delete this conversation"
        title="Delete this conversation"
      >
        <Trash2 />
      </Button>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title="Delete this conversation?"
        description={`"${titleOf(session)}" will be removed. Its runs stay in History.`}
        confirmLabel="Delete"
        onConfirm={deleteCurrent}
      />
    </div>
  );
}
