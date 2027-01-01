/**
 * Dialog - modal built on the browser's <dialog> element, which keeps focus
 * inside, closes on Escape and makes the page behind it inert.
 *
 * Dialog > DialogHeader/DialogTitle + DialogContent + DialogFooter.
 */

import { createContext, useContext, useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
  /** Max width of the dialog panel. */
  size?: "md" | "lg" | "xl";
}

const sizeClass = {
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-5xl",
};

const TitleIdContext = createContext<string | undefined>(undefined);

export function Dialog({ open, onOpenChange, children, size = "md" }: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    dialogRef.current?.showModal();
    // Mark the control to start on; otherwise the browser picks the first one.
    dialogRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => opener?.focus();
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault(); // React removes the element; see `open`
        onOpenChange(false);
      }}
      onClick={(event) => {
        // The panel fills the dialog, so a click on the dialog itself is a
        // click on the backdrop.
        if (event.target === event.currentTarget) onOpenChange(false);
      }}
      className={cn(
        "m-auto w-[calc(100%-2rem)] rounded-lg border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/60",
        sizeClass[size]
      )}
    >
      <TitleIdContext.Provider value={titleId}>
        <div className="flex max-h-[90dvh] flex-col overflow-hidden">{children}</div>
      </TitleIdContext.Provider>
    </dialog>
  );
}

interface DialogContentProps {
  children: React.ReactNode;
  className?: string;
}

export function DialogContent({ children, className }: DialogContentProps) {
  return <div className={cn("min-h-0 flex-1 overflow-y-auto", className)}>{children}</div>;
}

interface DialogHeaderProps {
  children: React.ReactNode;
  onClose?: () => void;
  className?: string;
}

export function DialogHeader({ children, onClose, className }: DialogHeaderProps) {
  return (
    <div className={cn("flex shrink-0 items-center justify-between border-b px-4 py-3", className)}>
      {children}
      {onClose && (
        <Button variant="ghost" size="icon" className="size-7" onClick={onClose} aria-label="Close">
          <X className="size-4" />
        </Button>
      )}
    </div>
  );
}

export function DialogTitle({ children, className }: { children: React.ReactNode; className?: string }) {
  const id = useContext(TitleIdContext);
  return (
    <h2 id={id} className={cn("text-sm font-semibold", className)}>
      {children}
    </h2>
  );
}

export function DialogFooter({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex shrink-0 justify-end gap-2 border-t px-4 py-3", className)}>
      {children}
    </div>
  );
}
