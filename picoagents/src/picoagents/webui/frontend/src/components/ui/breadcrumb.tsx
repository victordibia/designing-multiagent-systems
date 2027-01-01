import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function Breadcrumb({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <nav aria-label="breadcrumb" className={cn("min-w-0", className)}>
      <ol className="flex items-center gap-1.5 text-sm text-muted-foreground">{children}</ol>
    </nav>
  );
}

export function BreadcrumbItem({ children, className }: { children: React.ReactNode; className?: string }) {
  return <li className={cn("flex min-w-0 items-center gap-1.5", className)}>{children}</li>;
}

export function BreadcrumbLink({
  href,
  children,
  className,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <a href={href} className={cn("rounded-sm transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring", className)}>
      {children}
    </a>
  );
}

export function BreadcrumbPage({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span aria-current="page" className={cn("truncate font-medium text-foreground", className)}>
      {children}
    </span>
  );
}

export function BreadcrumbSeparator() {
  return (
    <li role="presentation" aria-hidden="true">
      <ChevronRight className="size-3.5" />
    </li>
  );
}
