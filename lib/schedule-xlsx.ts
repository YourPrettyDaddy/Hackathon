// Excel import/export for the calendar (browser only; SheetJS is loaded on demand).
// Kept free of client-only imports so the parser can be tested with plain node.
const WEEKDAYS = ["Даваа", "Мягмар", "Лхагва", "Пүрэв", "Баасан", "Бямба", "Ням"];

export type ScheduleRow = {
  code: string; name: string; grp: string; date: string; time: string; end: string;
  room: string; mode: string; teacher: string; raw: string;
};

const CODE_RE = /^[A-Z]{2,4}[\s-]?\d{3,4}[A-Z]?$/;
const pad = (n: number) => String(n).padStart(2, "0");

/** Excel serial day number → YYYY-MM-DD (UTC math avoids timezone drift). */
function serialToDate(n: number) {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
const looksLikeSerial = (n: number) => n > 40000 && n < 60000; // 2009 … 2064

/** Academic-year guess for dates written without a year ("12 сарын 15"). */
function yearFor(month: number) {
  const now = new Date();
  const startYear = now.getMonth() + 1 >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  return month >= 8 ? startYear : startYear + 1;
}

export function parseDate(v: unknown): string {
  if (typeof v === "number") return looksLikeSerial(v) ? serialToDate(v) : "";
  if (typeof v !== "string") return "";
  const s = v.trim();
  let m = s.match(/(20\d{2})[-./](\d{1,2})[-./](\d{1,2})/);
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = s.match(/(\d{1,2})[-./](\d{1,2})[-./](20\d{2})/);
  if (m) return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  m = s.match(/(\d{1,2})\s*(?:-р)?\s*сарын\s*(\d{1,2})/i);
  if (m && +m[1] <= 12 && +m[2] <= 31) return `${yearFor(+m[1])}-${pad(+m[1])}-${pad(+m[2])}`;
  return "";
}

export function parseTime(v: unknown): string {
  if (typeof v === "number" && v > 0 && v < 1) {
    const mins = Math.round(v * 24 * 60);
    return `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;
  }
  if (typeof v !== "string") return "";
  const m = v.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/);
  return m ? `${pad(+m[1])}:${m[2]}` : "";
}

/** "07:40 09:30", "07:40-09:30", "7.40–9.30" → ["07:40", "09:30"]; a single time → [t, ""]. */
export function parseTimeRange(v: unknown): [string, string] {
  if (typeof v === "string") {
    const m = v.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b\D+?\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/);
    if (m) return [`${pad(+m[1])}:${m[2]}`, `${pad(+m[3])}:${m[4]}`];
  }
  return [parseTime(v), ""];
}

// Order matters: the first unclaimed match wins, so the more specific titles come first
// (e.g. the UFE exam-format header "Танхимд цаасаар / Ам шалгалт / Мүүдлэ" also contains "танхим").
const HEADERS: [keyof ScheduleRow, RegExp][] = [
  ["grp", /групп|group|анги/i],
  ["mode", /цаасаар|мүүдлэ|moodle|хэлбэр|ам шалгалт/i],
  ["code", /код|code|индекс/i],
  ["teacher", /багш|teacher/i],
  ["room", /өрөө|танхим|байр|room/i],
  ["date", /огноо|өдөр|date/i],
  ["time", /цаг|time/i],
  ["name", /хичээл|нэр|course|subject/i],
];

/**
 * Read every sheet of a school exam-schedule workbook into flat rows.
 * The layout of these files varies, so each row is read two ways: by the header row when one is
 * found, and by scanning cells for things that look like a course code, a date and a time.
 * Dates in merged cells (written once for several rows) are carried down.
 */
export async function parseScheduleWorkbook(file: File): Promise<ScheduleRow[]> {
  return parseScheduleBuffer(await file.arrayBuffer());
}

export async function parseScheduleBuffer(data: ArrayBuffer | Uint8Array): Promise<ScheduleRow[]> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(data);
  const out: ScheduleRow[] = [];
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    // Merged cells (one date/room written across several groups) only hold a value in the top-left cell.
    for (const m of ws["!merges"] ?? []) {
      const top = ws[XLSX.utils.encode_cell(m.s)];
      if (!top) continue;
      for (let r = m.s.r; r <= m.e.r; r++)
        for (let c = m.s.c; c <= m.e.c; c++) {
          const ref = XLSX.utils.encode_cell({ r, c });
          if (!ws[ref] || ws[ref].v == null || ws[ref].v === "") ws[ref] = { ...top };
        }
    }
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: "" });
    let cols: Partial<Record<keyof ScheduleRow, number>> = {};
    let lastDate = parseDate(name); // some files put one exam day per sheet
    let lastTime = "";
    for (const row of rows) {
      const cells = row.map((c) => (typeof c === "string" ? c.trim() : c));
      const strings = cells.filter((c): c is string => typeof c === "string" && c !== "");
      if (!strings.length && !cells.some((c) => typeof c === "number")) continue;

      // A header row: several cells match known column titles.
      const found: Partial<Record<keyof ScheduleRow, number>> = {};
      cells.forEach((c, i) => {
        if (typeof c !== "string" || c.length > 80) return;
        const hit = HEADERS.find(([k, re]) => re.test(c) && found[k] === undefined);
        if (hit) found[hit[0]] = i;
      });
      if (Object.keys(found).length >= 3 && !strings.some((s) => CODE_RE.test(s.toUpperCase()))) {
        cols = found;
        continue;
      }

      const at = (k: keyof ScheduleRow) => (cols[k] !== undefined ? cells[cols[k]!] : undefined);
      const code = String(at("code") || strings.find((s) => CODE_RE.test(s.toUpperCase())) || "").toUpperCase().replace(/[\s-]/g, "");
      let date = parseDate(at("date")) || cells.map(parseDate).find(Boolean) || "";
      let [time, end] = parseTimeRange(at("time"));
      if (!time) [time, end] = parseTimeRange(cells.find((c) => parseTime(c)) ?? "");
      if (date) { lastDate = date; if (time) lastTime = time; }
      else { date = lastDate; if (!time) time = lastTime; }
      const courseName =
        (typeof at("name") === "string" && (at("name") as string)) ||
        strings.filter((s) => /[А-Яа-яӨөҮүЁё]{3,}/.test(s) && !parseDate(s)).sort((a, b) => b.length - a.length)[0] ||
        "";
      if (!code && !courseName) continue;
      if (!code && !date) continue; // titles, notes
      out.push({
        code,
        name: courseName,
        grp: String(at("grp") ?? "").trim().replace(/\.0+$/, ""),
        date,
        time,
        end,
        room: String(at("room") ?? "").trim(),
        mode: String(at("mode") ?? "").replace(/\s+/g, " ").trim(),
        teacher: String(at("teacher") ?? "").trim(),
        raw: cells.filter((c) => c !== "").join(" | ").slice(0, 600),
      });
    }
  }
  return out;
}

type ClassLike = { title: string; code: string; kind: string; weekday: number; start_time: string; end_time: string; room: string; teacher: string };
type EventLike = { title: string; kind: string; date: string; start_time: string; end_time: string; location: string; note: string };
const KIND: Record<string, string> = { lecture: "Лекц", seminar: "Семинар", lab: "Лаборатори", exam: "Шалгалт", deadline: "Хугацаа", event: "Үйл явдал" };

/** Download the student's timetable and events as an .xlsx file. */
export async function exportCalendar(classes: ClassLike[], events: EventLike[]) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  const s1 = XLSX.utils.aoa_to_sheet([
    ["Гараг", "Эхлэх", "Дуусах", "Код", "Хичээл", "Төрөл", "Өрөө", "Багш"],
    ...classes.map((c) => [WEEKDAYS[c.weekday - 1], c.start_time, c.end_time, c.code, c.title, KIND[c.kind] ?? c.kind, c.room, c.teacher]),
  ]);
  s1["!cols"] = [12, 8, 8, 10, 34, 12, 10, 22].map((wch) => ({ wch }));
  XLSX.utils.book_append_sheet(wb, s1, "Хичээлийн хуваарь");
  const s2 = XLSX.utils.aoa_to_sheet([
    ["Огноо", "Эхлэх", "Дуусах", "Гарчиг", "Төрөл", "Байршил", "Тэмдэглэл"],
    ...events.map((e) => [e.date, e.start_time, e.end_time, e.title, KIND[e.kind] ?? e.kind, e.location, e.note]),
  ]);
  s2["!cols"] = [12, 8, 8, 40, 12, 16, 40].map((wch) => ({ wch }));
  XLSX.utils.book_append_sheet(wb, s2, "Шалгалт, үйл явдал");
  XLSX.writeFile(wb, "minii-huvaari.xlsx");
}
