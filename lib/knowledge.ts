import "server-only";
import fs from "node:fs";
import path from "node:path";

/**
 * Knowledge base = markdown files in /knowledge. Each file starts with a small
 * frontmatter block (title, category, summary, order). The same files power
 * the "Баримт бичиг" menu AND the AI's system prompt, so what students read
 * is exactly what the assistant answers from.
 */
export type KnowledgeDoc = {
  slug: string;
  title: string;
  category: string;
  summary: string;
  order: number;
  body: string;
};

const DIR = path.join(process.cwd(), "knowledge");

function parse(slug: string, file: string): KnowledgeDoc {
  const raw = file.replace(/\r\n?/g, "\n"); // Windows checkouts have CRLF line endings
  const meta: Record<string, string> = {};
  let body = raw;
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?/);
  if (m) {
    for (const line of m[1].split("\n")) {
      const i = line.indexOf(":");
      if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
    body = raw.slice(m[0].length);
  }
  return {
    slug,
    title: meta.title || slug,
    category: meta.category || "Бусад",
    summary: meta.summary || "",
    order: Number(meta.order || 99),
    body: body.trim(),
  };
}

let cache: { at: number; docs: KnowledgeDoc[] } | null = null;

export function listDocs(): KnowledgeDoc[] {
  // Re-read at most every 10s so edits to /knowledge show up without a restart.
  if (cache && Date.now() - cache.at < 10_000) return cache.docs;
  const docs = fs
    .readdirSync(DIR)
    .filter((f) => f.endsWith(".md"))
    .map((f) => parse(f.replace(/\.md$/, ""), fs.readFileSync(path.join(DIR, f), "utf8")))
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  cache = { at: Date.now(), docs };
  return docs;
}

export function getDoc(slug: string): KnowledgeDoc | null {
  return listDocs().find((d) => d.slug === slug) ?? null;
}

export function knowledgeForPrompt(): string {
  return listDocs()
    .map((d) => `<document slug="${d.slug}" title="${d.title}">\n${d.body}\n</document>`)
    .join("\n\n");
}
