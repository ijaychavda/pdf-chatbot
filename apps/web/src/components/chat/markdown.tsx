"use client";

import { Children, isValidElement, memo, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import { CitationPill } from "@/components/chat/citation-pill";
import { cn } from "@/lib/format";
import type { Citation } from "@/lib/types";

interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const CITATION_RE = /\[(\d+(?:\s*,\s*\d+)*)\]/g;

function splitCitations(value: string): HastNode[] {
  const nodes: HastNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  CITATION_RE.lastIndex = 0;
  while ((match = CITATION_RE.exec(value)) !== null) {
    if (match.index > lastIndex) {
      nodes.push({ type: "text", value: value.slice(lastIndex, match.index) });
    }
    const nums = match[1]
      .split(",")
      .map((part) => parseInt(part.trim(), 10))
      .filter((n) => Number.isFinite(n) && n > 0 && n < 100);
    for (const num of nums) {
      nodes.push({
        type: "element",
        tagName: "span",
        properties: { dataCitation: String(num) },
        children: [{ type: "text", value: String(num) }],
      });
    }
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < value.length) {
    nodes.push({ type: "text", value: value.slice(lastIndex) });
  }
  return nodes;
}

function transformCitations(node: HastNode, insideCode: boolean): void {
  if (!node.children || node.children.length === 0) return;
  const nextInsideCode =
    insideCode ||
    (node.type === "element" && ["code", "pre", "a", "script", "style"].includes(node.tagName || ""));
  const nextChildren: HastNode[] = [];
  for (const child of node.children) {
    if (child.type === "text" && !nextInsideCode && typeof child.value === "string" && child.value.includes("[")) {
      nextChildren.push(...splitCitations(child.value));
    } else {
      if (child.type === "element") transformCitations(child, nextInsideCode);
      nextChildren.push(child);
    }
  }
  node.children = nextChildren;
}

/** Rehype plugin: turn inline [1] / [1, 2] references into clickable citation elements. */
function rehypeCitations() {
  return (tree: HastNode) => {
    transformCitations(tree, false);
  };
}

function extractText(children: ReactNode): string {
  return Children.toArray(children)
    .map((child) => {
      if (typeof child === "string" || typeof child === "number") return String(child);
      if (isValidElement<{ children?: ReactNode }>(child)) return extractText(child.props.children);
      return "";
    })
    .join("")
    .trim();
}

export interface MarkdownProps {
  content: string;
  citations?: Citation[];
  activeCitationNum?: number | null;
  onCitationOpen?: (citation: Citation | undefined, anchor: HTMLElement) => void;
  onCitationHover?: (citation: Citation | undefined, anchor: HTMLElement) => void;
  onCitationHoverEnd?: () => void;
  className?: string;
  compact?: boolean;
}

function MarkdownImpl({
  content,
  citations = [],
  activeCitationNum = null,
  onCitationOpen,
  onCitationHover,
  onCitationHoverEnd,
  className,
  compact = false,
}: MarkdownProps) {
  const byNum = new Map<number, Citation>();
  for (const citation of citations) {
    const key = citation.num ?? citation.citation_num;
    if (typeof key === "number") byNum.set(key, citation);
  }

  return (
    <div className={cn("markdown-body", compact && "markdown-compact", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeSanitize, rehypeCitations]}
        skipHtml
        components={{
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          span: (props: any) => {
            const raw = props.dataCitation ?? props["data-citation"];
            if (raw !== undefined && raw !== null) {
              const num = parseInt(String(raw), 10);
              const citation = byNum.get(num);
              return (
                <CitationPill
                  num={num}
                  citation={citation}
                  active={activeCitationNum === num}
                  onOpen={onCitationOpen ? (c, anchor) => onCitationOpen(c ?? citation, anchor) : undefined}
                  onHover={onCitationHover ? (c, anchor) => onCitationHover(c ?? citation, anchor) : undefined}
                  onHoverEnd={onCitationHoverEnd}
                />
              );
            }
            return <span {...props} />;
          },
          a: ({ children, href, ...rest }) => (
            <a href={href} target="_blank" rel="noopener noreferrer" {...rest}>
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className="thin-scrollbar -mx-1 my-3 overflow-x-auto px-1">
              <table>{children}</table>
            </div>
          ),
          pre: ({ children }) => {
            const text = extractText(children);
            return (
              <div className="group/code relative">
                <pre>{children}</pre>
                {text ? (
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard?.writeText(text)}
                    className="press absolute right-2 top-2 rounded-full bg-surface/90 px-2 py-1 text-[11px] font-semibold text-muted opacity-0 shadow-sm transition-opacity hover:text-primary group-hover/code:opacity-100"
                    aria-label="Copy code"
                  >
                    Copy
                  </button>
                ) : null}
              </div>
            );
          },
        }}
      >
        {content || ""}
      </ReactMarkdown>
    </div>
  );
}

export const Markdown = memo(MarkdownImpl);
