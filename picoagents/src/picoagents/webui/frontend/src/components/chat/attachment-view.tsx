/**
 * AttachmentView - an image or file that is part of a message.
 */

import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MultiModalMessage } from "@/types";

export function AttachmentView({ message }: { message: MultiModalMessage }) {
  const [hasImageError, setHasImageError] = useState(false);
  const filename = message.metadata?.filename || "attachment";
  const source = message.data
    ? `data:${message.mime_type};base64,${message.data}`
    : message.media_url;

  if (source && message.mime_type.startsWith("image/") && !hasImageError) {
    return (
      <img
        src={source}
        alt={filename}
        className="max-h-64 max-w-full rounded-md border"
        onError={() => setHasImageError(true)}
      />
    );
  }
  if (!source) return <span className="text-sm text-muted-foreground">{filename}</span>;
  return (
    <Button variant="outline" size="sm" asChild>
      <a href={source} download={filename}>
        <Download className="size-3.5" />
        {filename}
      </a>
    </Button>
  );
}
