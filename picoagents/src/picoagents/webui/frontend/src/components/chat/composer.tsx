/**
 * Composer - message input with attachments. Send turns into Stop during a
 * run, and the next message can be written while the agent works.
 */

import { useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowUp, FileText, Paperclip, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ACCEPTED_FILES,
  LONG_PASTE_LENGTH,
  buildUserMessages,
  readAttachments,
  textToFile,
  type Attachment,
} from "@/utils/attachments";
import type { Message } from "@/types";

const MAX_HEIGHT_PX = 200;

interface ComposerProps {
  /** Who receives the message; used in the placeholder and label. */
  recipient: string;
  draft: string;
  onDraftChange: (draft: string) => void;
  onSend: (messages: Message[]) => void;
  onStop: () => void;
  isRunning: boolean;
  isDisabled?: boolean;
}

export function Composer({
  recipient,
  draft,
  onDraftChange,
  onSend,
  onStop,
  isRunning,
  isDisabled = false,
}: ComposerProps) {
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const label = `Message ${recipient}`;
  const canSend = !isDisabled && (draft.trim() !== "" || attachments.length > 0);

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, MAX_HEIGHT_PX)}px`;
  }, [draft]);

  const addFiles = async (files: File[]) => {
    const added = await readAttachments(files);
    setAttachments((current) => [...current, ...added.attachments]);
    setProblems(added.problems);
  };

  const submit = async (event: React.SyntheticEvent) => {
    event.preventDefault();
    textareaRef.current?.focus();
    if (isRunning || !canSend) return;
    const messages = await buildUserMessages(draft.trim(), attachments);
    onDraftChange("");
    setAttachments([]);
    setProblems([]);
    onSend(messages);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    // While an input method is composing, Enter picks a candidate.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  };

  const handlePaste = (event: React.ClipboardEvent) => {
    const files = Array.from(event.clipboardData.files);
    const text = event.clipboardData.getData("text/plain");
    if (files.length === 0 && text.length <= LONG_PASTE_LENGTH) return;
    event.preventDefault();
    addFiles(files.length > 0 ? files : [textToFile(text)]);
  };

  const handleDrop = (event: React.DragEvent) => {
    if (event.dataTransfer.files.length === 0) return;
    event.preventDefault();
    addFiles(Array.from(event.dataTransfer.files));
  };

  return (
    <form onSubmit={submit} className="shrink-0 border-t p-3 sm:p-4">
      <div
        className="max-w-4xl rounded-lg border border-input bg-background shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring"
        onDrop={handleDrop}
        onDragOver={(event) => event.preventDefault()}
      >
        {attachments.length > 0 && (
          <ul aria-label="Attachments" className="flex flex-wrap gap-2 px-3 pt-3">
            {attachments.map(({ id, file, preview }) => (
              <li key={id} className="flex h-9 max-w-60 items-center gap-2 rounded-md border pl-2">
                {preview ? (
                  <img src={preview} alt="" className="size-6 rounded object-cover" />
                ) : (
                  <FileText className="size-4 shrink-0 text-muted-foreground" />
                )}
                <span className="truncate text-xs">{file.name}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => setAttachments((list) => list.filter((a) => a.id !== id))}
                >
                  <X className="size-3.5" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {problems.length > 0 && (
          <div role="alert" className="px-3 pt-2 text-xs text-destructive">
            {problems.map((problem) => (
              <div key={problem}>{problem}</div>
            ))}
          </div>
        )}
        <div className="flex items-end gap-1 p-1.5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            hidden
            accept={ACCEPTED_FILES}
            onChange={(event) => {
              addFiles(Array.from(event.target.files ?? []));
              event.target.value = ""; // so the same file can be picked again
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-muted-foreground"
            aria-label="Attach files"
            title="Attach images, PDFs or text files"
            onClick={() => fileInputRef.current?.click()}
          >
            <Paperclip />
          </Button>
          <textarea
            ref={textareaRef}
            rows={1}
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={`${label}...`}
            aria-label={label}
            aria-describedby={hintId}
            className="min-h-9 flex-1 resize-none bg-transparent px-1 py-2 text-base outline-none placeholder:text-muted-foreground md:text-sm"
          />
          <span id={hintId} className="sr-only">
            Enter sends, Shift+Enter starts a new line.
          </span>
          {isRunning ? (
            <Button
              key="stop"
              type="button"
              size="icon"
              aria-label="Stop"
              title="Stop"
              onClick={() => {
                onStop();
                textareaRef.current?.focus();
              }}
            >
              <Square className="size-3.5 fill-current" />
            </Button>
          ) : (
            <Button key="send" type="submit" size="icon" aria-label="Send" title="Send" disabled={!canSend}>
              <ArrowUp />
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}
