// Word (.docx) + print output for application forms (browser only). Mirrors FORM_PAGE_CSS:
// A4, margins 2 / 2 / 3 / 1.5 cm, Times New Roman 12pt, 1.5 lines; addressee block on the right half,
// centred bold title, justified paragraphs with a first-line indent, signature block.
import { htmlToBlocks } from "./esha";
import { FORM_PAGE_CSS } from "./forms";

const cm = (n: number) => Math.round(n * 567); // twips
const FONT = "Times New Roman";

/** Unfilled blanks are highlighted labels on screen; on paper they become a dotted line. */
function paperHtml(html: string) {
  return html.replace(/<span class="f-blank">[\s\S]*?<\/span>/g, "....................");
}

export const formFileName = (title: string) => `${title.replace(/[\\/:*?"<>|]+/g, " ").trim() || "ergodol"}.docx`;

export async function exportFormDocx(title: string, html: string) {
  const { doc, Packer } = await buildFormDocx(title, html);
  const blob = await Packer.toBlob(doc);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = formFileName(title);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** Server (mobile app download): the same file as bytes. Needs a DOMParser global, see /api/docs/export. */
export async function formDocxBuffer(title: string, html: string) {
  const { doc, Packer } = await buildFormDocx(title, html);
  return Packer.toBuffer(doc);
}

async function buildFormDocx(title: string, html: string) {
  const { AlignmentType, Document, Packer, Paragraph, TextRun, UnderlineType } = await import("docx");
  const root = new DOMParser().parseFromString(`<div>${paperHtml(html)}</div>`, "text/html").body.firstElementChild!;

  // Inline formatting from the editable page; blocks inside one element become line breaks.
  const runsOf = (el: Element, force: { bold?: boolean; italics?: boolean } = {}) => {
    const out: InstanceType<typeof TextRun>[] = [];
    htmlToBlocks(el.innerHTML).forEach((b, i) =>
      b.runs.forEach((r, j) =>
        out.push(
          new TextRun({
            text: r.text, font: FONT, size: 24,
            bold: r.bold || force.bold, italics: r.italic || force.italics,
            underline: r.underline ? { type: UnderlineType.SINGLE } : undefined,
            break: i > 0 && j === 0 ? 1 : undefined,
          })
        )
      )
    );
    return out;
  };

  const spacing = { before: 0, after: 120, line: 360 };
  const paragraphs: InstanceType<typeof Paragraph>[] = [];
  root.childNodes.forEach((node) => {
    if (node.nodeType !== 1) {
      const t = (node.textContent ?? "").trim();
      if (t) paragraphs.push(new Paragraph({ spacing, children: [new TextRun({ text: t, font: FONT, size: 24 })] }));
      return;
    }
    const el = node as Element;
    const cls = el.getAttribute("class") ?? "";
    if (cls.includes("f-to")) {
      paragraphs.push(new Paragraph({ indent: { left: cm(8) }, spacing: { before: 0, after: 480, line: 360 }, children: runsOf(el) }));
    } else if (cls.includes("f-title") || el.tagName.toUpperCase() === "H1") {
      paragraphs.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 0, after: 360, line: 360 }, children: runsOf(el, { bold: true }) }));
    } else if (cls.includes("f-subject")) {
      paragraphs.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing, children: runsOf(el, { italics: true }) }));
    } else if (cls.includes("f-sign")) {
      const ps = el.querySelectorAll("p");
      (ps.length ? [...ps] : [el]).forEach((p, i) =>
        paragraphs.push(new Paragraph({ indent: { left: cm(6.5) }, spacing: { before: i ? 0 : 600, after: 80, line: 360 }, children: runsOf(p) }))
      );
    } else {
      paragraphs.push(new Paragraph({ alignment: AlignmentType.JUSTIFIED, indent: { firstLine: cm(1.25) }, spacing, children: runsOf(el) }));
    }
  });

  const doc = new Document({
    creator: "UFE Hub",
    title,
    styles: { default: { document: { run: { font: FONT, size: 24 } } } },
    sections: [{
      properties: { page: { size: { width: cm(21), height: cm(29.7) }, margin: { top: cm(2), bottom: cm(2), left: cm(3), right: cm(1.5) } } },
      children: paragraphs,
    }],
  });
  return { doc, Packer };
}

/** Print / save as PDF through a clean window with only the page. */
export function printForm(title: string, html: string) {
  const w = window.open("", "_blank", "width=900,height=1100");
  if (!w) return false;
  const safeTitle = title.replace(/[<>&]/g, "");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${safeTitle}</title><style>
    @page{size:A4;margin:0}body{margin:0;background:#fff}${FORM_PAGE_CSS}.a4{box-shadow:none;margin:0 auto}
  </style></head><body><div class="a4">${paperHtml(html)}</div></body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 250);
  return true;
}
