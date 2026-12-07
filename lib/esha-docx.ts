// Word (.docx) export that follows the СЭЗИС written-work standard:
// A4, margins 2.5 / 2.0 / 3.0 / 2.0 cm, Times New Roman 12pt justified, 6pt before/after, 1.5 lines,
// page numbers top-right starting at «Оршил» (cover and contents unnumbered), APA reference list.
import { htmlToBlocks, PAGE, type Block, type DocData } from "./esha";

const cm = (n: number) => Math.round(n * 567); // twips
const pt = (n: number) => n * 2; // half-points
const FONT = PAGE.font;

export const docxFileName = (title: string) => `${title.replace(/[\\/:*?"<>|]+/g, " ").trim() || "barimt"}.docx`;

/** Browser: build the file and start the download. */
export async function exportDocx(title: string, data: DocData) {
  const { doc, Packer } = await buildDocx(title, data);
  const blob = await Packer.toBlob(doc);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = docxFileName(title);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Server (mobile app download): the same file as bytes. Needs a DOMParser global, see /api/docs/export. */
export async function docxBuffer(title: string, data: DocData) {
  const { doc, Packer } = await buildDocx(title, data);
  return Packer.toBuffer(doc);
}

async function buildDocx(title: string, data: DocData) {
  const { AlignmentType, Document, Footer, Header, LevelFormat, NumberFormat, Packer, PageNumber, Paragraph, TableOfContents, TextRun, UnderlineType } = await import("docx");

  const page = {
    size: { width: cm(21), height: cm(29.7) },
    margin: { top: cm(PAGE.marginTopCm), bottom: cm(PAGE.marginBottomCm), left: cm(PAGE.marginLeftCm), right: cm(PAGE.marginRightCm), header: cm(1.25), footer: cm(1) },
  };
  const run = (text: string, o: Record<string, unknown> = {}) => new TextRun({ text, font: FONT, size: pt(PAGE.sizePt), ...o });
  const centered = (children: InstanceType<typeof TextRun>[], before = 0, after = 0) =>
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before, after, line: 276 }, children });

  const blockToParagraph = (b: Block) => {
    const children = b.runs.map((r) => run(r.text, { bold: r.bold, italics: r.italic, underline: r.underline ? { type: UnderlineType.SINGLE } : undefined }));
    if (b.type === "h") return new Paragraph({ style: "Heading2", children: b.runs.map((r) => run(r.text, { bold: true, italics: r.italic })) });
    if (b.type === "li") return new Paragraph({ numbering: { reference: "bullets", level: 0 }, children });
    return new Paragraph({ children });
  };

  const body: InstanceType<typeof Paragraph>[] = [];
  data.sections.forEach((s, i) => {
    const blocks = htmlToBlocks(s.html);
    if (s.kind === "refs") {
      // НОМ ЗҮЙ: caps, bold, left; numbered entries, not bold, 0/0 spacing, 1.5 lines, hanging indent.
      body.push(new Paragraph({ style: "Heading1", alignment: AlignmentType.LEFT, pageBreakBefore: i > 0, children: [run(s.title.toUpperCase(), { bold: true })] }));
      blocks.forEach((b, n) =>
        body.push(
          new Paragraph({
            alignment: AlignmentType.LEFT,
            spacing: { before: 0, after: 0, line: 360 },
            indent: { left: cm(1), hanging: cm(1) },
            children: [run(`${n + 1}. `), ...b.runs.map((r) => run(r.text, { italics: r.italic }))],
          })
        )
      );
      return;
    }
    body.push(new Paragraph({ style: "Heading1", pageBreakBefore: i > 0, children: [run(s.title.toUpperCase(), { bold: true })] }));
    body.push(...blocks.map(blockToParagraph));
  });

  const sections: ConstructorParameters<typeof Document>[0]["sections"][number][] = [];
  const c = data.cover;
  if (c) {
    const line = (label: string, value: string) =>
      new Paragraph({ alignment: AlignmentType.LEFT, indent: { left: cm(7) }, spacing: { before: 60, after: 60, line: 276 }, children: [run(`${label} `, { bold: true }), run(value)] });
    // Cover (Хавсралт C / D) — its own section so the city/year line can sit in the footer, unnumbered.
    sections.push({
      properties: { page },
      footers: { default: new Footer({ children: [centered([run(c.city)])] }) },
      children: [
        centered([run(c.university.toUpperCase(), { size: pt(14), bold: true, underline: { type: UnderlineType.SINGLE } })]),
        centered([run(c.department.toUpperCase(), { size: pt(11), bold: true })], 120),
        centered([run(c.workType.toUpperCase(), { size: pt(36), bold: true })], cm(5.5), cm(1)),
        centered([run("Сэдэв: ", { size: pt(14), bold: true }), run(c.topic, { size: pt(14), italics: true })], 0, cm(4)),
        line("Хичээлийн нэр, код:", c.course),
        line("Анги, групп:", c.group),
        line("Гүйцэтгэсэн:", c.author),
        line("Шалгасан:", c.checkedBy),
        line("Огноо:", c.date),
      ],
    });
    // Contents — unnumbered. Word fills in the page numbers when the file is opened.
    sections.push({
      properties: { page },
      // Explicit empty header/footer: otherwise Word inherits the cover's footer.
      headers: { default: new Header({ children: [] }) },
      footers: { default: new Footer({ children: [] }) },
      children: [
        centered([run("АГУУЛГА", { bold: true })], 0, 240),
        new TableOfContents("Агуулга", { hyperlink: true, headingStyleRange: "1-2" }),
      ],
    });
  }
  sections.push({
    properties: { page: { ...page, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } } },
    footers: { default: new Footer({ children: [] }) },
    headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 0, after: 0 }, children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: pt(PAGE.sizePt) })] })] }) },
    children: body,
  });

  const heading = (size: number, align: (typeof AlignmentType)[keyof typeof AlignmentType]) => ({
    basedOn: "Normal", next: "Normal", quickFormat: true,
    run: { font: FONT, size: pt(size), bold: true, color: "000000" },
    paragraph: { alignment: align, spacing: { before: 240, after: 120, line: 360 } },
  });
  const doc = new Document({
    title,
    features: { updateFields: true },
    styles: {
      default: {
        document: {
          run: { font: FONT, size: pt(PAGE.sizePt) },
          paragraph: { alignment: AlignmentType.JUSTIFIED, spacing: { before: PAGE.spacingPt * 20, after: PAGE.spacingPt * 20, line: 240 * PAGE.lineSpacing } },
        },
      },
      paragraphStyles: [
        { id: "Heading1", name: "Heading 1", ...heading(12, AlignmentType.CENTER) },
        { id: "Heading2", name: "Heading 2", ...heading(12, AlignmentType.LEFT) },
      ],
    },
    numbering: {
      config: [{ reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: cm(1.27), hanging: cm(0.63) } } } }] }],
    },
    sections,
  });
  return { doc, Packer };
}
