import { CircleAlert } from "lucide-react";

interface FailureProps {
  title?: string;
  children: React.ReactNode;
}

/** Something that went wrong, with the reason given by the server or model. */
export function Failure({ title = "Run failed", children }: FailureProps) {
  return (
    <div className="flex max-w-2xl gap-3 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
      <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
      <div className="min-w-0">
        <div className="font-medium text-destructive">{title}</div>
        <div className="mt-0.5 [overflow-wrap:anywhere]">{children}</div>
      </div>
    </div>
  );
}
