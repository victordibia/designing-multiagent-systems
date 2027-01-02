/**
 * PageHeader - the single page-title contract for every view.
 * Title (text-lg) + optional description + actions slot on the right.
 */

import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  return (
    <div className={cn("flex shrink-0 flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b px-4 py-3", className)}>
      <div className="min-w-0 flex-1 basis-60">
        <h1 className="flex flex-wrap items-center gap-2 text-lg font-semibold leading-tight [overflow-wrap:anywhere]">{title}</h1>
        {description && (
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
