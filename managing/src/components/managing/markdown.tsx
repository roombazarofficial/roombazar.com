import Link from "next/link";
import type { ReactNode } from "react";

/**
 * A small Markdown renderer for blog articles.
 *
 * It builds React elements, never an HTML string, so nothing an author types
 * can inject markup or script. Links only allow http(s), mailto, tel and
 * site-relative URLs. Supported: ## / ### / #### headings, paragraphs,
 * - and 1. lists, > quotes, --- rules, ![alt](url) images on their own line,
 * **bold**, *italic*, `code` and [text](url).
 *
 * Copy of frontend/src/components/blog/markdown.tsx, used for the editor's
 * live preview. Change both together.
 */

type Block =
  | { kind: "heading"; level: 2 | 3 | 4; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "quote"; text: string }
  | { kind: "image"; alt: string; src: string }
  | { kind: "rule" };

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[*_`[\]()]/g, "")
    .replace(/[^a-z0-9ऀ-ॿ]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let quote: string[] = [];

  const flush = () => {
    if (paragraph.length) blocks.push({ kind: "paragraph", text: paragraph.join(" ") });
    if (list) blocks.push({ kind: "list", ...list });
    if (quote.length) blocks.push({ kind: "quote", text: quote.join(" ") });
    paragraph = [];
    list = null;
    quote = [];
  };

  for (const raw of lines) {
    const line = raw.trim();

    if (!line) {
      flush();
      continue;
    }

    const heading = /^(#{1,4})\s+(.+)$/.exec(line);
    if (heading) {
      flush();
      // The page title is the only h1, so "#" becomes h2.
      const level = Math.min(4, Math.max(2, heading[1]!.length)) as 2 | 3 | 4;
      blocks.push({ kind: "heading", level, text: heading[2]!.replace(/#+$/, "").trim() });
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flush();
      blocks.push({ kind: "rule" });
      continue;
    }

    const image = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(line);
    if (image) {
      flush();
      if (safeUrl(image[2]!)) blocks.push({ kind: "image", alt: image[1]!, src: image[2]! });
      continue;
    }

    const bullet = /^[-*+]\s+(.+)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.+)$/.exec(line);
    if (bullet || numbered) {
      const ordered = Boolean(numbered);
      if (paragraph.length || quote.length || (list && list.ordered !== ordered)) flush();
      list ??= { ordered, items: [] };
      list.items.push((bullet ?? numbered)![1]!);
      continue;
    }

    const quoted = /^>\s?(.*)$/.exec(line);
    if (quoted) {
      if (paragraph.length || list) flush();
      quote.push(quoted[1]!);
      continue;
    }

    if (list) {
      // A wrapped line continues the last list item.
      list.items[list.items.length - 1] += ` ${line}`;
      continue;
    }
    if (quote.length) flush();
    paragraph.push(line);
  }

  flush();
  return blocks;
}

function safeUrl(url: string): boolean {
  return /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(url);
}

const INLINE = /(\*\*([^*]+)\*\*|__([^_]+)__|\*([^*]+)\*|_([^_\s][^_]*)_|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\))/g;

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let index = 0;

  for (const match of text.matchAll(INLINE)) {
    const start = match.index ?? 0;
    if (start > last) out.push(text.slice(last, start));
    const key = `${keyPrefix}-${index++}`;
    const [, , bold1, bold2, em1, em2, code, linkText, href] = match;

    if (bold1 ?? bold2) out.push(<strong key={key}>{renderInline((bold1 ?? bold2)!, key)}</strong>);
    else if (em1 ?? em2) out.push(<em key={key}>{renderInline((em1 ?? em2)!, key)}</em>);
    else if (code) out.push(<code key={key}>{code}</code>);
    else if (linkText && href) {
      if (!safeUrl(href)) out.push(linkText);
      else if (href.startsWith("/") || href.startsWith("#"))
        out.push(<Link key={key} href={href}>{renderInline(linkText, key)}</Link>);
      else
        out.push(
          <a key={key} href={href} target="_blank" rel="noopener noreferrer">
            {renderInline(linkText, key)}
          </a>,
        );
    }
    last = start + match[0].length;
  }

  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({
  source,
  imageSrc = (src) => src,
}: {
  source: string;
  /** Lets the caller resize images, e.g. through Cloudinary. */
  imageSrc?: (src: string) => string;
}) {
  return (
    <>
      {parseMarkdown(source).map((block, i) => {
        const key = `b${i}`;
        switch (block.kind) {
          case "heading": {
            const Tag = `h${block.level}` as "h2" | "h3" | "h4";
            return (
              <Tag key={key} id={slugifyHeading(block.text)}>
                {renderInline(block.text, key)}
              </Tag>
            );
          }
          case "paragraph":
            return <p key={key}>{renderInline(block.text, key)}</p>;
          case "list": {
            const Tag = block.ordered ? "ol" : "ul";
            return (
              <Tag key={key}>
                {block.items.map((item, j) => (
                  <li key={`${key}-${j}`}>{renderInline(item, `${key}-${j}`)}</li>
                ))}
              </Tag>
            );
          }
          case "quote":
            return <blockquote key={key}>{renderInline(block.text, key)}</blockquote>;
          case "image":
            return (
              <figure key={key}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imageSrc(block.src)} alt={block.alt} loading="lazy" decoding="async" />
                {block.alt && <figcaption>{block.alt}</figcaption>}
              </figure>
            );
          case "rule":
            return <hr key={key} />;
        }
      })}
    </>
  );
}
