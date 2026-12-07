import "server-only";
import fs from "node:fs";
import path from "node:path";

/**
 * Knowledge base = markdown files in /knowledge. Each file starts with a small
 * frontmatter block (title, category, summary, order, optional source/source_url).
 * - knowledge/*.md         = "core" handbook, always in the AI's system prompt.
 * - knowledge/infosys/*.md = UFE regulations transcribed from infosys.ufe.edu.mn; too large to send
 *   whole, so the AI gets the matching sections per question (lib/kb-search.ts).
 * Both power the "Журам, стандарт" reader, so what students read is what the assistant answers from.
 */
export type KnowledgeDoc = {
  slug: string;
  title: string;
  category: string;
  summary: string;
  order: number;
  body: string;
  origin: "core" | "infosys";
  source: string;
  sourceUrl: string;
};

const DIR = path.join(process.cwd(), "knowledge");

function parse(slug: string, file: string, origin: KnowledgeDoc["origin"]): KnowledgeDoc {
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
    origin,
    source: meta.source || "",
    sourceUrl: /^https:\/\//.test(meta.source_url || "") ? meta.source_url : "",
  };
}

let cache: { at: number; docs: KnowledgeDoc[] } | null = null;

export function listDocs(): KnowledgeDoc[] {
  // Re-read at most every 10s so edits to /knowledge show up without a restart.
  if (cache && Date.now() - cache.at < 10_000) return cache.docs;
  const read = (dir: string, origin: KnowledgeDoc["origin"]) =>
    fs.existsSync(dir)
      ? fs.readdirSync(dir).filter((f) => f.endsWith(".md")).map((f) => parse(f.replace(/\.md$/, ""), fs.readFileSync(path.join(dir, f), "utf8"), origin))
      : [];
  const docs = [...read(DIR, "core"), ...read(path.join(DIR, "infosys"), "infosys")].sort(
    (a, b) => a.order - b.order || a.title.localeCompare(b.title)
  );
  cache = { at: Date.now(), docs };
  return docs;
}

export function getDoc(slug: string): KnowledgeDoc | null {
  return listDocs().find((d) => d.slug === slug) ?? null;
}

/** The always-included core handbook (infosys regulations are retrieved per question instead). */
export function knowledgeForPrompt(): string {
  return listDocs()
    .filter((d) => d.origin === "core")
    .map((d) => `<document slug="${d.slug}" title="${d.title}">\n${d.body}\n</document>`)
    .join("\n\n");
}
