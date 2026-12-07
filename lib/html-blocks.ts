// DOM-free rich-text → blocks conversion, so Word files can be built in the browser AND on the server.
// Handles the small markup our editors produce: p/div/h1–h4/ul/ol/li, b/strong, i/em, u, br, span.

export type Run = { text: string; bold?: boolean; italic?: boolean; underline?: boolean };
export type Block = { type: "p" | "h" | "li"; runs: Run[]; /** nearest enclosing `f-*` layout class (forms) */ cls?: string };

const BLOCK_TAGS = new Set(["p", "div", "li", "h1", "h2", "h3", "h4", "ul", "ol"]);
const VOID_TAGS = new Set(["br", "img", "hr", "input", "meta", "link", "wbr"]);
const DROP_TAGS = new Set(["script", "style", "template"]);
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", laquo: "«", raquo: "»", ndash: "–", mdash: "—", hellip: "…" };

export function decodeEntities(s: string) {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

type Frame = { tag: string; fmt: Omit<Run, "text">; type: Block["type"]; cls?: string };

/** Flatten HTML into paragraphs, sub-headings and bullet items. Unknown markup is dropped, text kept. */
export function htmlToBlocks(html: string): Block[] {
  const blocks: Block[] = [];
  let open: Block | null = null;
  const stack: Frame[] = [{ tag: "#root", fmt: {}, type: "p" }];
  const top = () => stack[stack.length - 1];
  const flush = () => {
    if (open && open.runs.some((r) => r.text.trim())) blocks.push(open);
    open = null;
  };
  let dropDepth = 0;
  const re = /<!--[\s\S]*?-->|<(\/)?([a-zA-Z][a-zA-Z0-9]*)([^>]*?)(\/)?>|([^<]+)|</g;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    const [, closing, rawTag, attrs = "", selfClose, text] = m;
    if (text !== undefined || (!rawTag && m[0] === "<")) {
      if (dropDepth) continue;
      const t = decodeEntities(text ?? "<").replace(/\s+/g, " ");
      if (!t) continue;
      const f = top();
      open ??= { type: f.type, runs: [], ...(f.cls ? { cls: f.cls } : {}) };
      open.runs.push({ text: t, ...f.fmt });
      continue;
    }
    if (!rawTag) continue; // comment
    const tag = rawTag.toLowerCase();
    if (DROP_TAGS.has(tag)) {
      dropDepth += closing ? -1 : 1;
      if (dropDepth < 0) dropDepth = 0;
      continue;
    }
    if (dropDepth) continue;
    if (tag === "br") { flush(); continue; }
    if (VOID_TAGS.has(tag)) continue;
    const isBlock = BLOCK_TAGS.has(tag);
    if (closing) {
      // Pop to the matching open tag (tolerates unclosed inline tags).
      const i = stack.map((s) => s.tag).lastIndexOf(tag);
      if (i > 0) stack.length = i;
      if (isBlock) flush();
      continue;
    }
    const parent = top();
    const fmt = { ...parent.fmt };
    if (tag === "b" || tag === "strong") fmt.bold = true;
    if (tag === "i" || tag === "em") fmt.italic = true;
    if (tag === "u") fmt.underline = true;
    const type: Block["type"] = tag === "li" ? "li" : /^h\d$/.test(tag) ? "h" : tag === "p" || tag === "div" ? "p" : parent.type;
    const clsAttr = attrs.match(/\bclass\s*=\s*["']([^"']*)["']/i)?.[1] ?? "";
    const layout = clsAttr.split(/\s+/).find((c) => c.startsWith("f-") && c !== "f-blank");
    const frame: Frame = { tag, fmt, type, cls: (isBlock && layout) || parent.cls };
    if (isBlock) flush();
    if (selfClose) continue;
    stack.push(frame);
  }
  flush();
  return blocks;
}
