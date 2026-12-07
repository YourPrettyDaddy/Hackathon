import "server-only";
import { db, hasFts } from "./db";
import { listDocs } from "./knowledge";
import { ftsQuery, scoreText, searchTerms, splitSections } from "./kb-text";

export type Passage = { kind: "doc" | "news"; ref: string; title: string; heading: string; body: string; date?: string };

declare global {
  // eslint-disable-next-line no-var
  var __kbIndexSig: string | undefined;
}

/** (Re)index knowledge documents into kb_fts when the files changed. News rows are indexed by the news sync. */
export function ensureKbIndex() {
  if (!hasFts()) return;
  const docs = listDocs();
  const sig = docs.map((d) => `${d.slug}:${d.body.length}:${d.title}`).join("|");
  if (globalThis.__kbIndexSig === sig) return;
  const ins = db.prepare("INSERT INTO kb_fts (kind, ref, title, heading, body) VALUES ('doc', ?, ?, ?, ?)");
  db.transaction(() => {
    db.prepare("DELETE FROM kb_fts WHERE kind = 'doc'").run();
    for (const d of docs) for (const s of splitSections(d.body)) ins.run(d.slug, d.title, s.heading, s.body);
  })();
  globalThis.__kbIndexSig = sig;
}

export function indexNews(n: { id: number; title: string; abstract: string; body: string }) {
  if (!hasFts()) return;
  db.prepare("DELETE FROM kb_fts WHERE kind = 'news' AND ref = ?").run(String(n.id));
  db.prepare("INSERT INTO kb_fts (kind, ref, title, heading, body) VALUES ('news', ?, ?, '', ?)").run(
    String(n.id), n.title, [n.abstract, n.body].filter(Boolean).join("\n\n").slice(0, 6000)
  );
}

/**
 * Best-matching knowledge sections and news for a question (BM25). Core handbook docs are skipped by default
 * because they are already in the system prompt in full.
 */
export function searchKb(question: string, opts: { limit?: number; includeCore?: boolean } = {}): Passage[] {
  if (!hasFts()) return scanKb(question, opts);
  const match = ftsQuery(question);
  if (!match) return [];
  ensureKbIndex();
  const core = new Set(opts.includeCore ? [] : listDocs().filter((d) => d.origin === "core").map((d) => d.slug));
  let rows: { kind: "doc" | "news"; ref: string; title: string; heading: string; body: string }[];
  try {
    rows = db
      .prepare(
        `SELECT kind, ref, title, heading, body FROM kb_fts WHERE kb_fts MATCH ?
         ORDER BY bm25(kb_fts, 0, 0, 4.0, 2.0, 1.0) LIMIT ?`
      )
      .all(match, (opts.limit ?? 8) * 3) as typeof rows;
  } catch (e) {
    console.error("[kb-search]", e);
    return [];
  }
  const dates = db.prepare("SELECT published_at FROM news WHERE id = ?");
  const out: Passage[] = [];
  for (const r of rows) {
    if (r.kind === "doc" && core.has(r.ref)) continue;
    const p: Passage = { ...r };
    if (r.kind === "news") p.date = (dates.get(Number(r.ref)) as { published_at: string } | undefined)?.published_at.slice(0, 10);
    out.push(p);
    if (out.length >= (opts.limit ?? 8)) break;
  }
  return out;
}

/** Retrieved passages as a prompt block. */
export function passagesForPrompt(passages: Passage[]): string {
  return passages
    .map((p) =>
      p.kind === "news"
        ? `<passage type="infosys мэдээ" title="${p.title.replace(/"/g, "'")}" date="${p.date ?? ""}" link="https://infosys.ufe.edu.mn/news/list/${p.ref}">\n${p.body.slice(0, 2500)}\n</passage>`
        : `<passage type="журам" title="${p.title.replace(/"/g, "'")}" section="${p.heading.replace(/"/g, "'")}" link="/handbook/${p.ref}">\n${p.body}\n</passage>`
    )
    .join("\n\n");
}

/** Fallback without FTS5 (node:sqlite): score knowledge sections and recent news in memory. */
function scanKb(question: string, opts: { limit?: number; includeCore?: boolean }): Passage[] {
  const terms = searchTerms(question);
  if (!terms.length) return [];
  const scored: { p: Passage; s: number }[] = [];
  for (const d of listDocs()) {
    if (d.origin === "core" && !opts.includeCore) continue;
    for (const sec of splitSections(d.body)) {
      const s = scoreText(terms, d.title, sec.heading, sec.body);
      if (s > 0) scored.push({ p: { kind: "doc", ref: d.slug, title: d.title, heading: sec.heading, body: sec.body }, s });
    }
  }
  const news = db.prepare("SELECT id, title, abstract, body, published_at FROM news ORDER BY published_at DESC LIMIT 400").all() as {
    id: number; title: string; abstract: string; body: string; published_at: string;
  }[];
  for (const n of news) {
    const body = [n.abstract, n.body].filter(Boolean).join("\n\n").slice(0, 6000);
    const s = scoreText(terms, n.title, "", body);
    if (s > 0) scored.push({ p: { kind: "news", ref: String(n.id), title: n.title, heading: "", body, date: n.published_at.slice(0, 10) }, s });
  }
  return scored.sort((a, b) => b.s - a.s).slice(0, opts.limit ?? 8).map((x) => x.p);
}
