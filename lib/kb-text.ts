// Pure text helpers for knowledge retrieval (no server imports, so they can be unit-tested with node).

// Very common Mongolian function words that would match everything.
const STOP = new Set([
  "бол", "нь", "юу", "вэ", "бэ", "уу", "үү", "юм", "энэ", "тэр", "ямар", "яаж", "хэд", "хэдэн", "хэзээ", "хаана",
  "бөгөөд", "болон", "буюу", "гэж", "гэх", "гэсэн", "байна", "байдаг", "байх", "бий", "биш", "ба", "мөн", "дээр",
  "миний", "минь", "би", "чи", "та", "надад", "хийх", "авах", "болох", "вэй", "the", "and", "for", "what", "how",
]);

/**
 * Turn a free-text question into an FTS5 MATCH expression. Mongolian is agglutinative
 * ("шалгалт", "шалгалтын", "шалгалтаа"), so each word becomes a prefix query on its stem-ish head.
 * Returns "" when nothing searchable is left.
 */
export function ftsQuery(question: string, maxTerms = 12): string {
  return searchTerms(question, maxTerms)
    .map((t) => (t.prefix ? `"${t.text}"*` : `"${t.text}"`))
    .join(" OR ");
}

/** Search stems for a question: numbers match exactly, words by their head (prefix). */
export function searchTerms(question: string, maxTerms = 12): { text: string; prefix: boolean }[] {
  const words = (question.toLocaleLowerCase("mn").match(/[\p{L}\p{N}]{2,}/gu) ?? []).filter((w) => !STOP.has(w));
  const out = new Map<string, { text: string; prefix: boolean }>();
  for (const w of words) {
    if (/^\d+$/.test(w)) {
      out.set(w, { text: w, prefix: false });
      continue;
    }
    const head = w.length > 5 ? w.slice(0, Math.max(4, Math.ceil(w.length * 0.6))) : w;
    if (head.length >= 3) out.set(head, { text: head, prefix: true });
  }
  return [...out.values()].slice(0, maxTerms);
}

/**
 * In-memory relevance score (used when SQLite has no FTS5): count term hits at word starts,
 * weighted like the FTS ranking — title 4, heading 2, body 1.
 */
export function scoreText(terms: { text: string; prefix: boolean }[], title: string, heading: string, body: string): number {
  if (!terms.length) return 0;
  const fields: [string, number][] = [[title, 4], [heading, 2], [body, 1]];
  let score = 0;
  for (const t of terms) {
    const re = new RegExp(`(?:^|[^\\p{L}\\p{N}])${t.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}${t.prefix ? "" : "(?![\\p{L}\\p{N}])"}`, "giu");
    for (const [text, w] of fields) {
      const n = (text.toLocaleLowerCase("mn").match(re) ?? []).length;
      if (n) score += w * (1 + Math.log(n));
    }
  }
  return score;
}

export type Section = { heading: string; body: string };

/** Split a markdown document into retrievable sections (by `##` headings), each at most ~maxChars. */
export function splitSections(body: string, maxChars = 2200): Section[] {
  const parts = body.split(/^(?=##\s)/m);
  const out: Section[] = [];
  for (const part of parts) {
    const text = part.trim();
    if (!text) continue;
    const m = text.match(/^##\s+(.+)$/m);
    const heading = m && text.startsWith("##") ? m[1].trim() : "";
    if (text.length <= maxChars) {
      out.push({ heading, body: text });
      continue;
    }
    // Long section: pack paragraphs into chunks, repeating the heading for context.
    let buf = "";
    for (const para of text.split(/\n{2,}/)) {
      if (buf && buf.length + para.length > maxChars) {
        out.push({ heading, body: buf.trim() });
        buf = heading ? `## ${heading} (үргэлжлэл)\n\n` : "";
      }
      buf += para + "\n\n";
    }
    if (buf.trim()) out.push({ heading, body: buf.trim() });
  }
  return out;
}

const ENTITIES: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", laquo: "«", raquo: "»", ndash: "–", mdash: "—", hellip: "…" };

/** infosys news bodies are HTML; keep paragraph/line structure, drop tags, decode entities. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr|table|ul|ol)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) ? String.fromCodePoint(n) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
