// Document catalog: student application forms (өргөдөл/хүсэлт) + the ЭША report templates.
// Shared by the client (catalog, editor, preview) and the API (template allow-list), so keep it pure.
//
// These forms are SAMPLE layouts ("загвар") in the standard Mongolian application format — UFE does not
// publish official forms on infosys. Each cites the regulation it relies on so students can check it.

export type Student = { name: string; code: string; program: string; course: string; phone: string; email: string };
export type StudentKey = keyof Student;

export type FieldDef = {
  key: string;
  label: string;
  type: "text" | "textarea" | "date" | "select";
  required?: boolean; // default true
  options?: string[];
  source?: StudentKey; // auto-filled from the student's profile / infosys
  placeholder?: string;
  help?: string;
  group?: string;
};

export type Category = "ergodol" | "esha";
export type LawRef = { label: string; slug?: string };

export type DocTemplate = {
  key: string;
  category: Category;
  folder: string;
  title: string;
  description: string;
  lawRefs: LawRef[];
  /** "form" = this file renders it; "esha" = the ЭША report editor (lib/esha.ts) */
  kind: "form" | "esha";
  fields: FieldDef[];
  /** Heading printed on the page. */
  heading?: string;
};

export const CATEGORIES: { id: Category | "all" | "popular"; label: string }[] = [
  { id: "all", label: "Бүгд" },
  { id: "popular", label: "Түгээмэл" },
  { id: "ergodol", label: "Өргөдөл, хүсэлт" },
  { id: "esha", label: "ЭША тайлан" },
];

export const FOLDERS: Record<Category, string[]> = {
  ergodol: ["Чөлөө", "Хичээл", "Дүн", "Шилжилт", "Тодорхойлолт", "Ерөнхий"],
  esha: ["Тайлан"],
};

const STUDENT_FIELDS: FieldDef[] = [
  { key: "name", label: "Овог, нэр", type: "text", source: "name", group: "Оюутны мэдээлэл" },
  { key: "code", label: "Оюутны код", type: "text", source: "code", group: "Оюутны мэдээлэл" },
  { key: "program", label: "Хөтөлбөр / мэргэжил", type: "text", source: "program", group: "Оюутны мэдээлэл" },
  { key: "course", label: "Курс", type: "text", source: "course", group: "Оюутны мэдээлэл" },
  { key: "phone", label: "Утас", type: "text", source: "phone", group: "Оюутны мэдээлэл" },
];
const ADDRESSEE: FieldDef = {
  key: "to", label: "Хэнд", type: "text", group: "Хүлээн авагч",
  placeholder: "Бакалаврын сургалтын албаны дарга",
};
const DATE: FieldDef = { key: "date", label: "Огноо", type: "date", group: "Огноо" };

export const TEMPLATES: DocTemplate[] = [
  {
    key: "chuluu", category: "ergodol", folder: "Чөлөө", kind: "form", heading: "ӨРГӨДӨЛ",
    title: "Сургалтын чөлөө авах хүсэлт",
    description: "Эрүүл мэнд, гэр бүл, санхүү зэрэг шалтгаанаар улирал эсвэл жилээр чөлөө авах",
    lawRefs: [{ label: "БСЗБЖ 5.3 — чөлөө", slug: "04-irts-choloo-tetgeleg" }, { label: "Оюутны гарын авлага", slug: "infosys-28" }],
    fields: [
      ...STUDENT_FIELDS, ADDRESSEE,
      { key: "reason", label: "Шалтгаан", type: "select", group: "Хүсэлт", options: ["эрүүл мэндийн", "гэр бүлийн", "санхүүгийн", "гадаадад суралцах, ажиллах", "цэргийн алба хаах", "хувийн"] },
      { key: "period", label: "Хугацаа", type: "select", group: "Хүсэлт", options: ["нэг улирлын", "нэг жилийн"] },
      { key: "from", label: "Эхлэх улирал", type: "text", group: "Хүсэлт", placeholder: "2026-2027 оны хаврын улирал" },
      { key: "details", label: "Дэлгэрэнгүй тайлбар", type: "textarea", group: "Хүсэлт", required: false },
      { key: "attachments", label: "Хавсралт", type: "text", group: "Хүсэлт", required: false, placeholder: "Эмчийн магадлагаа" },
      DATE,
    ],
  },
  {
    key: "w-hicheel", category: "ergodol", folder: "Хичээл", kind: "form", heading: "ХҮСЭЛТ",
    title: "Хичээлээс татгалзах (W) хүсэлт",
    description: "Судалж буй хичээлээсээ W үнэлгээтэйгээр татгалзах — улирал дуусахаас 7 хоногийн өмнө",
    lawRefs: [{ label: "БСЗБЖ — W үнэлгээ", slug: "02-dun-gpa" }],
    fields: [
      ...STUDENT_FIELDS, ADDRESSEE,
      { key: "term", label: "Улирал", type: "text", group: "Хичээл", placeholder: "2026-2027 оны намрын улирал" },
      { key: "courseCode", label: "Хичээлийн код", type: "text", group: "Хичээл", placeholder: "MAT115" },
      { key: "courseName", label: "Хичээлийн нэр", type: "text", group: "Хичээл" },
      { key: "group", label: "Групп", type: "text", group: "Хичээл", required: false },
      { key: "teacher", label: "Багш", type: "text", group: "Хичээл", required: false },
      { key: "reason", label: "Шалтгаан", type: "textarea", group: "Хичээл" },
      DATE,
    ],
  },
  {
    key: "dun-gomdol", category: "ergodol", folder: "Дүн", kind: "form", heading: "ГОМДОЛ",
    title: "Дүнгийн гомдол",
    description: "Явц, шалгалт, бие даалтын дүнгээ дахин хянуулах",
    lawRefs: [{ label: "Санал, гомдол шийдвэрлэх журам", slug: "infosys-21" }, { label: "Үнэлгээ ба шалгалт", slug: "03-shalgalt" }],
    fields: [
      ...STUDENT_FIELDS, { ...ADDRESSEE, placeholder: "Тэнхимийн эрхлэгч" },
      { key: "courseCode", label: "Хичээлийн код", type: "text", group: "Дүн" },
      { key: "courseName", label: "Хичээлийн нэр", type: "text", group: "Дүн" },
      { key: "teacher", label: "Багш", type: "text", group: "Дүн", required: false },
      { key: "assessment", label: "Үнэлгээний хэлбэр", type: "select", group: "Дүн", options: ["явцын шалгалт", "улирлын эцсийн шалгалт", "бие даалт", "ирц, идэвх"] },
      { key: "score", label: "Авсан оноо / дүн", type: "text", group: "Дүн" },
      { key: "reason", label: "Гомдлын үндэслэл", type: "textarea", group: "Дүн" },
      DATE,
    ],
  },
  {
    key: "shiljilt", category: "ergodol", folder: "Шилжилт", kind: "form", heading: "ӨРГӨДӨЛ",
    title: "Шилжин суралцах хүсэлт",
    description: "Хөтөлбөр, сургалтын хэлбэр солих эсвэл өөр сургууль руу шилжих",
    lawRefs: [{ label: "Шилжилт хөдөлгөөний журам", slug: "infosys-12" }, { label: "БСЗБЖ 5.5 — шилжилт", slug: "04-irts-choloo-tetgeleg" }],
    fields: [
      ...STUDENT_FIELDS, ADDRESSEE,
      { key: "type", label: "Шилжилтийн төрөл", type: "select", group: "Шилжилт", options: ["хөтөлбөр хооронд", "сургалтын хэлбэр хооронд", "өөр их сургууль руу"] },
      { key: "to_program", label: "Шилжих хөтөлбөр / сургууль", type: "text", group: "Шилжилт" },
      { key: "from", label: "Эхлэх улирал", type: "text", group: "Шилжилт", placeholder: "2026-2027 оны хаврын улирал" },
      { key: "reason", label: "Шалтгаан", type: "textarea", group: "Шилжилт" },
      DATE,
    ],
  },
  {
    key: "todorhoilolt", category: "ergodol", folder: "Тодорхойлолт", kind: "form", heading: "ХҮСЭЛТ",
    title: "Тодорхойлолт гаргуулах хүсэлт",
    description: "Суралцаж буйг тодорхойлох лавлагаа — ажил, тэтгэлэг, виз, даатгалд",
    lawRefs: [{ label: "Оюутны гарын авлага", slug: "infosys-28" }],
    fields: [
      ...STUDENT_FIELDS, { ...ADDRESSEE, placeholder: "Бүртгэл, мэдээллийн алба" },
      { key: "purpose", label: "Зориулалт", type: "select", group: "Тодорхойлолт", options: ["ажилд орох", "тэтгэлэгт хамрагдах", "виз мэдүүлэх", "нийгмийн даатгал", "банк, зээл", "бусад"] },
      { key: "org", label: "Хүргүүлэх байгууллага", type: "text", group: "Тодорхойлолт", required: false },
      { key: "lang", label: "Хэл", type: "select", group: "Тодорхойлолт", options: ["монгол", "англи"] },
      { key: "copies", label: "Хувь", type: "select", group: "Тодорхойлолт", options: ["1", "2", "3"] },
      DATE,
    ],
  },
  {
    key: "ergodol", category: "ergodol", folder: "Ерөнхий", kind: "form", heading: "ӨРГӨДӨЛ",
    title: "Ерөнхий өргөдөл",
    description: "Ямар ч асуудлаар сургуулийн удирдлага, албанд хандах чөлөөт өргөдөл",
    lawRefs: [{ label: "Санал, гомдол шийдвэрлэх журам", slug: "infosys-21" }],
    fields: [
      ...STUDENT_FIELDS, ADDRESSEE,
      { key: "subject", label: "Агуулга (гарчиг)", type: "text", group: "Өргөдөл", placeholder: "Төлбөрийн хугацаа сунгуулах тухай" },
      { key: "body", label: "Өргөдлийн текст", type: "textarea", group: "Өргөдөл" },
      DATE,
    ],
  },
  {
    key: "biye-daalt", category: "esha", folder: "Тайлан", kind: "esha", title: "Бие даан гүйцэтгэх ажил",
    description: "Хавсралт C нүүр, агуулга, оршил, бүлгүүд, дүгнэлт, ном зүй",
    lawRefs: [{ label: "ЭША формат", slug: "07-esha-format" }, { label: "Нүүр хуудас", slug: "08-nuur-huudas" }], fields: [],
  },
  {
    key: "dadlaga", category: "esha", folder: "Тайлан", kind: "esha", title: "Дадлагын ажлын тайлан",
    description: "Хавсралт D нүүр, байгууллагын танилцуулга, гүйцэтгэсэн ажил",
    lawRefs: [{ label: "ЭША формат", slug: "07-esha-format" }, { label: "Ажлын байранд суурилсан дадлага", slug: "infosys-25" }], fields: [],
  },
  {
    key: "blank", category: "esha", folder: "Тайлан", kind: "esha", title: "Хоосон ЭША баримт",
    description: "Нүүргүй, зөвхөн ЭША форматын хуудас", lawRefs: [{ label: "ЭША формат", slug: "07-esha-format" }], fields: [],
  },
];

export const TEMPLATE_KEYS = TEMPLATES.map((t) => t.key);
export const getTemplate = (key: string) => TEMPLATES.find((t) => t.key === key);

/** Fields that count toward "бөглөсөн X / Y". */
export const requiredFields = (t: DocTemplate) => t.fields.filter((f) => f.required !== false);

export function prefill(t: DocTemplate, student: Student, today: string): Record<string, string> {
  const v: Record<string, string> = {};
  for (const f of t.fields) {
    if (f.source && student[f.source]) v[f.key] = student[f.source];
    if (f.type === "date") v[f.key] = today;
  }
  return v;
}

// ---------------------------------------------------------------- rendering (A4 preview / print / Word)
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** "2026-12-07" → "2026 оны 12 дугаар сарын 07" */
export function mnDate(iso: string) {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[1]} оны ${+m[2]} дугаар сарын ${m[3]}` : iso;
}

export function renderForm(t: DocTemplate, values: Record<string, string>): string {
  const label = (k: string) => t.fields.find((f) => f.key === k)?.label ?? k;
  const v = (k: string, fallback?: string) => {
    const s = (values[k] ?? "").trim();
    if (s) return esc(s);
    if (fallback !== undefined) return esc(fallback);
    return `<span class="f-blank">${esc(label(k))}</span>`;
  };
  const opt = (k: string) => ((values[k] ?? "").trim() ? esc(values[k].trim()) : "");
  const para = (s: string) => `<p>${s}</p>`;
  const paras = (k: string) => {
    const s = (values[k] ?? "").trim();
    return s ? s.split(/\n{2,}|\n/).map((line) => para(esc(line))).join("") : para(`<span class="f-blank">${esc(label(k))}</span>`);
  };
  const who = `${v("program")} хөтөлбөрийн ${v("course")}-р курсийн оюутан ${v("name")} (${v("code")})`;
  const to = `<div class="f-to">${v("to", t.fields.find((f) => f.key === "to")?.placeholder)} танаа</div>`;
  const title = `<h1 class="f-title">${esc(t.heading ?? "ӨРГӨДӨЛ")}</h1>`;
  const sign = `<div class="f-sign"><p>Өргөдөл гаргасан: ................................ /${v("name")}/</p><p>Утас: ${v("phone")}</p><p>${values.date ? esc(mnDate(values.date)) : v("date")}</p></div>`;

  let body = "";
  switch (t.key) {
    case "chuluu":
      body =
        para(`Би ${who} нь ${v("reason")} шалтгаанаар ${v("period")} хугацаагаар сургалтын чөлөө авахыг хүсэж байна. Чөлөө эхлэх улирал: ${v("from")}.`) +
        (opt("details") ? paras("details") : "") +
        para("Чөлөөний хугацаа дуусмагц суралцахаа үргэлжлүүлэх болно. Хүсэлтийг минь шийдвэрлэж өгнө үү.") +
        (opt("attachments") ? para(`Хавсралт: ${opt("attachments")}`) : "");
      break;
    case "w-hicheel":
      body =
        para(`Би ${who} нь одоо судалж буй ${v("courseCode")} «${v("courseName")}» хичээлээс${opt("group") ? ` (групп ${opt("group")}${opt("teacher") ? `, багш ${opt("teacher")}` : ""})` : ""} W үнэлгээтэйгээр татгалзахыг хүсэж байна. Улирал: ${v("term")}.`) +
        para(`Шалтгаан:`) + paras("reason") +
        para("Хичээлийн төлбөр буцаагдахгүй, дахин судлахдаа шинээр бүртгүүлэхийг ойлгож байна.");
      break;
    case "dun-gomdol":
      body =
        para(`Би ${who} нь ${v("courseCode")} «${v("courseName")}» хичээлийн${opt("teacher") ? ` (багш ${opt("teacher")})` : ""} үнэлгээний талаар гомдол гаргаж байна. Үнэлгээний хэлбэр: ${v("assessment")}; авсан оноо, дүн: ${v("score")}.`) +
        para("Гомдлын үндэслэл:") + paras("reason") +
        para("Иймд дүнг минь дахин хянаж, шийдвэрлэж өгнө үү.");
      break;
    case "shiljilt":
      body =
        para(`Би ${who} нь шилжин суралцахыг хүсэж байна. Шилжих хөтөлбөр / сургууль: ${v("to_program")}; шилжилтийн төрөл: ${v("type")}; эхлэх улирал: ${v("from")}.`) +
        para("Шалтгаан:") + paras("reason") +
        para("Хүсэлтийг минь шилжилт хөдөлгөөний журмын дагуу шийдвэрлэж өгнө үү.");
      break;
    case "todorhoilolt":
      body =
        para(`Би ${who} нь ${v("purpose")} зорилгоор${opt("org") ? ` (хүргүүлэх байгууллага: ${opt("org")})` : ""} ${v("lang")} хэл дээрх суралцаж буйг тодорхойлох тодорхойлолтыг ${v("copies")} хувь гаргуулахыг хүсэж байна.`) +
        para("Хүсэлтийг минь шийдвэрлэж өгнө үү.");
      break;
    case "ergodol":
      body = `<p class="f-subject">${v("subject")}</p>` + para(`Би ${who} нь дараах асуудлаар өргөдөл гаргаж байна.`) + paras("body") + para("Өргөдлийг минь шийдвэрлэж өгнө үү.");
      break;
  }
  return `${to}${title}${body}${sign}`;
}

/** Page CSS shared by the on-screen A4 preview, print window and (as a reference) the Word export. */
export const FORM_PAGE_CSS = `
.a4{width:210mm;min-height:297mm;padding:20mm 15mm 20mm 30mm;background:#fff;color:#111;box-sizing:border-box;
  font-family:"Times New Roman",Times,serif;font-size:12pt;line-height:1.5}
.a4 .f-to{margin-left:50%;text-align:left;margin-bottom:24pt}
.a4 .f-title{text-align:center;font-size:12pt;font-weight:bold;letter-spacing:2px;margin:0 0 18pt}
.a4 .f-subject{text-align:center;font-style:italic;text-indent:0}
.a4 p{margin:0 0 6pt;text-align:justify;text-indent:1.25cm}
.a4 .f-sign{margin-top:30pt;margin-left:40%}
.a4 .f-sign p{text-indent:0;text-align:left;margin:0 0 4pt}
.a4 .f-blank{background:#fff3c4;color:#8a6200;border-radius:2px;padding:0 3px;font-style:italic}
`;
