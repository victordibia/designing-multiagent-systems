/**
 * ContentRenderer - renders Markdown from the model as React elements.
 *
 * marked only tokenizes; no HTML string is ever injected into the page. Raw
 * HTML in a reply is shown as text, links must be http(s) or mailto, and
 * images become links so that a reply cannot make the browser call a server.
 */

import { Fragment, memo, type ReactNode } from "react";
import { lexer, type Token, type Tokens } from "marked";
import { CopyButton } from "@/components/ui/copy-button";
import { cn } from "@/lib/utils";

/** GitHub flavour (tables, task lists), and a newline in a reply is a line break. */
const OPTIONS = { gfm: true, breaks: true };

const SAFE_URL = /^(https?:|mailto:)/i;

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&nbsp;": "\u00a0",
};

function decode(text: string): string {
  return text.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (entity) => ENTITIES[entity]);
}

function renderAll(tokens: Token[] | undefined): ReactNode {
  return tokens?.map((token, index) => <Fragment key={index}>{render(token)}</Fragment>);
}

function renderLink(href: string, children: ReactNode): ReactNode {
  if (!SAFE_URL.test(href)) return children;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="break-words font-medium underline underline-offset-2 hover:no-underline"
    >
      {children}
    </a>
  );
}

function renderHeading(token: Tokens.Heading): ReactNode {
  // The page title is h1, so headings inside a message start at h3.
  const Tag = `h${Math.min(token.depth + 2, 6)}` as "h3" | "h4" | "h5" | "h6";
  const size = token.depth === 1 ? "text-lg" : token.depth === 2 ? "text-base" : "text-sm";
  return <Tag className={cn("mt-4 font-semibold first:mt-0", size)}>{renderAll(token.tokens)}</Tag>;
}

function renderCode(token: Tokens.Code): ReactNode {
  const language = token.lang?.split(/\s/)[0];
  return (
    <div className="overflow-hidden rounded-md border bg-muted/50">
      <div className="flex items-center justify-between border-b px-3 py-0.5 text-xs text-muted-foreground">
        <span className="font-mono">{language || "text"}</span>
        <CopyButton text={token.text} label="Copy code" />
      </div>
      <pre tabIndex={0} className="overflow-x-auto p-3 font-mono text-xs leading-relaxed">
        {token.text}
      </pre>
    </div>
  );
}

function renderList(token: Tokens.List): ReactNode {
  const Tag = token.ordered ? "ol" : "ul";
  const isTaskList = token.items.some((item) => item.task);
  return (
    <Tag
      start={token.ordered && token.start !== "" ? Number(token.start) : undefined}
      className={cn(
        "space-y-1",
        isTaskList ? "list-none" : token.ordered ? "list-decimal pl-6" : "list-disc pl-6"
      )}
    >
      {token.items.map((item, index) => (
        <li key={index}>{renderAll(item.tokens)}</li>
      ))}
    </Tag>
  );
}

function renderTable(token: Tokens.Table): ReactNode {
  return (
    <div tabIndex={0} role="group" aria-label="Table" className="overflow-x-auto rounded-md border">
      <table className="w-full border-collapse text-sm">
        <thead className="bg-muted/50 text-left">
          <tr>
            {token.header.map((cell, index) => (
              <th key={index} className="border-b px-3 py-1.5 font-medium">
                {renderAll(cell.tokens)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {token.rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="border-b last:border-b-0">
              {row.map((cell, index) => (
                <td key={index} className="px-3 py-1.5 align-top">
                  {renderAll(cell.tokens)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function render(token: Token): ReactNode {
  switch (token.type) {
    case "space":
      return null;
    case "heading":
      return renderHeading(token as Tokens.Heading);
    case "paragraph":
      return <p>{renderAll(token.tokens)}</p>;
    case "code":
      return renderCode(token as Tokens.Code);
    case "blockquote":
      return (
        <blockquote className="space-y-3 border-l-2 pl-3 text-muted-foreground">
          {renderAll(token.tokens)}
        </blockquote>
      );
    case "list":
      return renderList(token as Tokens.List);
    case "table":
      return renderTable(token as Tokens.Table);
    case "hr":
      return <hr />;
    case "strong":
      return <strong className="font-semibold">{renderAll(token.tokens)}</strong>;
    case "em":
      return <em>{renderAll(token.tokens)}</em>;
    case "del":
      return <del>{renderAll(token.tokens)}</del>;
    case "codespan":
      return (
        <code className="break-words rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]">
          {token.text}
        </code>
      );
    case "br":
      return <br />;
    case "checkbox":
      return (
        <input
          type="checkbox"
          checked={Boolean(token.checked)}
          disabled
          readOnly
          aria-label={token.checked ? "Done" : "Not done"}
          className="mr-2 align-middle"
        />
      );
    case "link":
      return renderLink(token.href, renderAll(token.tokens));
    case "image":
      return renderLink(token.href, token.text || token.href);
    case "text":
      return token.tokens ? renderAll(token.tokens) : decode(token.text);
    default:
      // html, escape and anything added later: show it as it was written.
      return token.type === "escape" ? decode(token.text) : token.raw;
  }
}

/** Only the last message changes while a reply streams; the rest is memoized. */
export const ContentRenderer = memo(function ContentRenderer({ children }: { children: string }) {
  return (
    <div className="min-w-0 space-y-3 [overflow-wrap:anywhere]">{renderAll(lexer(children, OPTIONS))}</div>
  );
});
