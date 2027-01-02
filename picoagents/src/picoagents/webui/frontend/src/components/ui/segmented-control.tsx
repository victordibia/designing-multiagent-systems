/**
 * SegmentedControl - the single segmented/pill-toggle pattern.
 * Replaces four hand-rolled variants (header mode pills, runs filters,
 * transport picker, etc.).
 */

import { cn } from "@/lib/utils";

interface SegmentedControlProps<T extends string> {
  value: T;
  onValueChange: (value: T) => void;
  /** What is being chosen, for screen readers. */
  label: string;
  options: Array<{ value: T; label: React.ReactNode }>;
  className?: string;
}

export function SegmentedControl<T extends string>({
  value,
  onValueChange,
  label,
  options,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("inline-flex items-center gap-0.5 rounded-lg bg-muted p-0.5", className)}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          className={cn(
            "flex min-h-7 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
            value === option.value
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
          onClick={() => onValueChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
