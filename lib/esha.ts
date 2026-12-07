// Document model + templates for the СЭЗИС written-work standard (Хавсралт 2; covers per Хавсралт C / D).
// The numeric rules themselves live in knowledge/07-esha-format.md and 08-nuur-huudas.md.

export type Cover = {
  university: string; department: string; workType: string; topic: string;
  course: string; group: string; author: string; checkedBy: string; date: string; city: string;
};
export type Section = { id: string; title: string; kind: "text" | "refs"; html: string };
export type DocData = { cover: Cover | null; sections: Section[] };
export type TemplateId = "biye-daalt" | "dadlaga" | "blank";

/** Page setup of the standard, in one place so the screen, print and Word export agree. */
export const PAGE = { marginTopCm: 2.5, marginBottomCm: 2, marginLeftCm: 3, marginRightCm: 2, font: "Times New Roman", sizePt: 12, lineSpacing: 1.5, spacingPt: 6 };

export const TEMPLATES: { id: TemplateId; name: string; desc: string }[] = [
  { id: "biye-daalt", name: "Бие даан гүйцэтгэх ажил", desc: "Хавсралт C нүүр, агуулга, оршил, бүлгүүд, дүгнэлт, ном зүй" },
  { id: "dadlaga", name: "Дадлагын ажлын тайлан", desc: "Хавсралт D нүүр, байгууллагын танилцуулга, гүйцэтгэсэн ажил" },
  { id: "blank", name: "Хоосон баримт", desc: "Нүүргүй, зөвхөн ЭША форматын хуудас" },
];

const uid = () => Math.random().toString(36).slice(2, 9);
const text = (title: string, hint: string): Section => ({ id: uid(), title, kind: "text", html: `<p>${hint}</p>` });
const refs = (): Section => ({
  id: uid(), title: "НОМ ЗҮЙ", kind: "refs",
  html: "<p>Овог, Н. (2025). Номын нэр. Улаанбаатар: Хэвлэлийн газар.</p><p>Author, A. A. (2024). Title of the work. Publisher.</p>",
});

export function newDoc(template: TemplateId, author: { username: string; studentCode: string }): DocData {
  const year = new Date().getFullYear();
  const cover = (workType: string): Cover => ({
    university: "Санхүү, эдийн засгийн их сургууль",
    department: "Тэнхимийн нэр",
    workType,
    topic: "Сэдвийн нэр",
    course: "Хичээлийн нэр / КОД000",
    group: "1-000",
    author: `${author.username}${author.studentCode ? ` /${author.studentCode}/` : ""}`,
    checkedBy: "Багшийн цол, овог нэр",
    date: `${year}.${String(new Date().getMonth() + 1).padStart(2, "0")}.${String(new Date().getDate()).padStart(2, "0")}`,
    city: `Улаанбаатар. ${year}`,
  });
  if (template === "biye-daalt")
    return {
      cover: cover("Бие даан гүйцэтгэх ажил"),
      sections: [
        text("Оршил", "Сэдвийн үндэслэл, зорилго, зорилтоо энд бичнэ."),
        text("Нэгдүгээр бүлэг. Онолын хэсэг", "Үндсэн ойлголт, онолын тоймоо энд бичнэ."),
        text("Хоёрдугаар бүлэг. Судалгааны хэсэг", "Судалгаа, шинжилгээний үр дүнгээ энд бичнэ."),
        text("Дүгнэлт", "Гол дүгнэлт, саналаа энд бичнэ."),
        refs(),
      ],
    };
  if (template === "dadlaga")
    return {
      cover: cover("Дадлагын ажлын тайлан"),
      sections: [
        text("Оршил", "Дадлагын зорилго, хугацаа, хийсэн газраа энд бичнэ."),
        text("Нэгдүгээр бүлэг. Байгууллагын танилцуулга", "Байгууллагын түүх, бүтэц, үйл ажиллагааг энд бичнэ."),
        text("Хоёрдугаар бүлэг. Гүйцэтгэсэн ажил", "Дадлагын хугацаанд хийсэн ажлаа энд бичнэ."),
        text("Дүгнэлт, санал", "Сурсан зүйл, дүгнэлт, саналаа энд бичнэ."),
        refs(),
      ],
    };
  return { cover: null, sections: [text("Гарчиг", "Бичвэрээ энд бичнэ.")] };
}

export const newSection = (): Section => text("Шинэ бүлэг", "Бичвэрээ энд бичнэ.");

// ---- rich text → neutral blocks (used for sanitising and for the Word export) ----
export type Run = { text: string; bold?: boolean; italic?: boolean; underline?: boolean };
export type Block = { type: "p" | "h" | "li"; runs: Run[] };

/** Flatten the editor's HTML into paragraphs, sub-headings and bullet items. Unknown markup is dropped. */
export function htmlToBlocks(html: string): Block[] {
  const root = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html").body.firstElementChild!;
  const blocks: Block[] = [];
  let open: Block | null = null;
  const flush = () => {
    if (open && open.runs.some((r) => r.text.trim())) blocks.push(open);
    open = null;
  };
  // nodeType numbers (3 = text, 1 = element) instead of Node/HTMLElement globals, so the server-side
  // Word export can run this with linkedom's DOMParser.
  const walk = (node: Node, fmt: Omit<Run, "text">, type: Block["type"]) => {
    if (node.nodeType === 3) {
      const t = (node.textContent ?? "").replace(/\s+/g, " ");
      if (!t) return;
      open ??= { type, runs: [] };
      open.runs.push({ text: t, ...fmt });
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = (node as Element).tagName.toUpperCase();
    if (tag === "BR") return flush();
    const next = { ...fmt };
    if (tag === "B" || tag === "STRONG") next.bold = true;
    if (tag === "I" || tag === "EM") next.italic = true;
    if (tag === "U") next.underline = true;
    const isBlock = ["P", "DIV", "LI", "H1", "H2", "H3", "H4", "UL", "OL"].includes(tag);
    const childType: Block["type"] = tag === "LI" ? "li" : /^H\d$/.test(tag) ? "h" : tag === "P" || tag === "DIV" ? "p" : type;
    if (isBlock) flush();
    node.childNodes.forEach((c) => walk(c, next, childType));
    if (isBlock) flush();
  };
  root.childNodes.forEach((c) => walk(c, {}, "p"));
  flush();
  return blocks;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Rebuild safe HTML from blocks — everything loaded into the editor goes through this. */
export function cleanHtml(html: string): string {
  const out: string[] = [];
  let inList = false;
  for (const b of htmlToBlocks(html)) {
    const inner = b.runs
      .map((r) => {
        let t = esc(r.text);
        if (r.bold) t = `<b>${t}</b>`;
        if (r.italic) t = `<i>${t}</i>`;
        if (r.underline) t = `<u>${t}</u>`;
        return t;
      })
      .join("");
    if (b.type === "li") {
      if (!inList) out.push("<ul>");
      inList = true;
      out.push(`<li>${inner}</li>`);
      continue;
    }
    if (inList) out.push("</ul>");
    inList = false;
    out.push(b.type === "h" ? `<h3>${inner}</h3>` : `<p>${inner}</p>`);
  }
  if (inList) out.push("</ul>");
  return out.join("");
}
