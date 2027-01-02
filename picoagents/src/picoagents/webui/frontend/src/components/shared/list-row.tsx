/**
 * ListRow - one row of a list page. The title is the link or button, and its
 * click area covers the row; `actions` stay separate controls on top of it.
 */

import { cn } from "@/lib/utils";

interface ListRowProps {
  title: string;
  /** Where the row leads: a route, or a callback for pages without one. */
  to?: string;
  onSelect?: () => void;
  badges?: React.ReactNode;
  description?: React.ReactNode;
  /** Small facts, e.g. duration. They wrap below the title on phones. */
  facts?: React.ReactNode;
  actions?: React.ReactNode;
}

const TITLE =
  "min-w-0 truncate text-left text-sm font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring";

export function ListRow({
  title,
  to,
  onSelect,
  badges,
  description,
  facts,
  actions,
}: ListRowProps) {
  return (
    <li className="relative flex items-center gap-2 py-2.5 pl-4 pr-2 hover:bg-accent/60">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
        <div className="min-w-0 flex-1 basis-64">
          <div className="flex items-center gap-2">
            {to ? (
              <a href={`#${to}`} className={TITLE}>
                {title}
              </a>
            ) : onSelect ? (
              <button type="button" onClick={onSelect} className={cn(TITLE, "cursor-pointer")}>
                {title}
              </button>
            ) : (
              <span className="truncate text-sm font-medium">{title}</span>
            )}
            <span className="flex shrink-0 items-center gap-1.5">{badges}</span>
          </div>
          {description && (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{description}</p>
          )}
        </div>
        {facts && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-muted-foreground">
            {facts}
          </div>
        )}
      </div>
      {actions && <div className="relative flex shrink-0 items-center">{actions}</div>}
    </li>
  );
}
