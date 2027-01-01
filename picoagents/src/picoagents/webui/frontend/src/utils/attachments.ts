/**
 * Files attached to a message: validation, previews, and conversion to the
 * MultiModalMessage format the server expects.
 */

import type { Message, MultiModalMessage } from "@/types";

export interface Attachment {
  id: string;
  file: File;
  /** Data URL, for images only. */
  preview?: string;
}

const MAX_FILE_SIZE = 50 * 1024 * 1024;
export const ACCEPTED_FILES = "image/*,.pdf,.txt,.json,.csv,.md";
const ACCEPTED_NAME = /\.(pdf|txt|json|csv|md)$/i;

/** Pasted text longer than this becomes a file instead of filling the input. */
export const LONG_PASTE_LENGTH = 8000;

function readAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Returns the usable files, and a sentence about each one that is not. */
export async function readAttachments(
  files: File[]
): Promise<{ attachments: Attachment[]; problems: string[] }> {
  const attachments: Attachment[] = [];
  const problems: string[] = [];
  for (const file of files) {
    const isImage = file.type.startsWith("image/");
    if (file.size > MAX_FILE_SIZE) {
      problems.push(`${file.name} is larger than 50 MB.`);
    } else if (!isImage && !ACCEPTED_NAME.test(file.name)) {
      problems.push(`${file.name} is not a supported type (images, PDF, text, JSON, CSV, Markdown).`);
    } else {
      attachments.push({
        id: `${file.name}-${file.lastModified}-${Math.random()}`,
        file,
        preview: isImage ? await readAsDataURL(file) : undefined,
      });
    }
  }
  return { attachments, problems };
}

export function textToFile(text: string): File {
  return new File([text], `pasted-text-${Date.now()}.txt`, { type: "text/plain" });
}

/** One message per file; the text goes with the first. */
export async function buildUserMessages(
  text: string,
  attachments: Attachment[]
): Promise<Message[]> {
  if (attachments.length === 0) return [{ role: "user", content: text, source: "user" }];
  return Promise.all(
    attachments.map(async ({ file, preview }, index): Promise<MultiModalMessage> => {
      const dataUrl = preview ?? (await readAsDataURL(file));
      return {
        role: "user",
        content: (index === 0 && text) || `Uploaded ${file.name}`,
        source: "user",
        mime_type: file.type || "application/octet-stream",
        data: dataUrl.split(",")[1],
        metadata: { filename: file.name, size: file.size },
      };
    })
  );
}
