/**
 * JsonBlock - the single pretty-printed JSON pattern.
 */

import { cn } from "@/lib/utils";

export function JsonBlock({ value, className }: { value: unknown; className?: string }) {
  return (
    <pre
      tabIndex={0} // scrolls, so it must be reachable from the keyboard
      className={cn(
        "overflow-auto rounded-md bg-muted/60 p-2 font-mono text-xs leading-relaxed [overflow-wrap:anywhere]",
        className
      )}
    >
      {typeof value === "string" ? value : JSON.stringify(value, null, 2)}
    </pre>
  );
}
