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
  const words = (question.toLocaleLowerCase("mn").match(/[\p{L}\p{N}]{2,}/gu) ?? []).filter((w) => !STOP.has(w));
  const terms = new Set<string>();
  for (const w of words) {
    if (/^\d+$/.test(w)) {
      if (w.length >= 2) terms.add(`"${w}"`);
      continue;
    }
    const head = w.length > 5 ? w.slice(0, Math.max(4, Math.ceil(w.length * 0.6))) : w;
    if (head.length >= 3) terms.add(`"${head}"*`);
  }
  return [...terms].slice(0, maxTerms).join(" OR ");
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
