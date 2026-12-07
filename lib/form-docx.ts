// Word (.docx) + print output for application forms. The builder runs in the browser and in Node. Mirrors FORM_PAGE_CSS:
// A4, margins 2 / 2 / 3 / 1.5 cm, Times New Roman 12pt, 1.5 lines; addressee block on the right half,
// centred bold title, justified paragraphs with a first-line indent, signature block.
import { htmlToBlocks, type Run } from "./html-blocks";
import { FORM_PAGE_CSS } from "./forms";

const cm = (n: number) => Math.round(n * 567); // twips
const FONT = "Times New Roman";

/** Unfilled blanks are highlighted labels on screen; on paper they become a dotted line. */
export function paperHtml(html: string) {
  return html.replace(/<span class="f-blank">[\s\S]*?<\/span>/g, "....................");
}

/** Build the Word document for a form page (works in the browser and in Node). */
export async function buildFormDocument(title: string, html: string) {
  const { AlignmentType, Document, Paragraph, TextRun, UnderlineType } = await import("docx");
  const runsOf = (runs: Run[], force: { bold?: boolean; italics?: boolean } = {}) =>
    runs.map((r) => new TextRun({
      text: r.text, font: FONT, size: 24,
      bold: r.bold || force.bold, italics: r.italic || force.italics,
      underline: r.underline ? { type: UnderlineType.SINGLE } : undefined,
    }));
  const spacing = { before: 0, after: 120, line: 360 };
  let signFirst = true;
  const paragraphs = htmlToBlocks(paperHtml(html)).map((b) => {
    if (b.cls === "f-to") return new Paragraph({ indent: { left: cm(8) }, spacing: { before: 0, after: 480, line: 360 }, children: runsOf(b.runs) });
    if (b.cls === "f-title" || b.type === "h") return new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 0, after: 360, line: 360 }, children: runsOf(b.runs, { bold: true }) });
    if (b.cls === "f-subject") return new Paragraph({ alignment: AlignmentType.CENTER, spacing, children: runsOf(b.runs, { italics: true }) });
    if (b.cls === "f-sign") {
      const p = new Paragraph({ indent: { left: cm(6.5) }, spacing: { before: signFirst ? 600 : 0, after: 80, line: 360 }, children: runsOf(b.runs) });
      signFirst = false;
      return p;
    }
    return new Paragraph({ alignment: AlignmentType.JUSTIFIED, indent: { firstLine: cm(1.25) }, spacing, children: runsOf(b.runs) });
  });
  return new Document({
    creator: "UFE Hub",
    title,
    styles: { default: { document: { run: { font: FONT, size: 24 } } } },
    sections: [{
      properties: { page: { size: { width: cm(21), height: cm(29.7) }, margin: { top: cm(2), bottom: cm(2), left: cm(3), right: cm(1.5) } } },
      children: paragraphs,
    }],
  });
}

/** Browser: build and download. */
export async function exportFormDocx(title: string, html: string) {
  const { Packer } = await import("docx");
  const blob = await Packer.toBlob(await buildFormDocument(title, html));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${title.replace(/[\\/:*?"<>|]+/g, " ").trim() || "ergodol"}.docx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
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
