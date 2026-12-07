// Run: node scripts/test-schedule-xlsx.ts
// Builds a workbook with the same layout as UFE's official final-exam schedule
// ("2026-2027 оны намрын улирлын эцсийн шалгалтын хуваарийн төсөл.xlsx": title rows, header on row 6,
// columns B–M, merged date/room cells, subtotal rows) and checks the parser reads it.
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { parseScheduleBuffer, parseTimeRange } from "../lib/schedule-xlsx.ts";

const H = ["", "№", "Багшийн нэр", "Хичээлийн код", "Хичээлийн нэр", "Группын дугаар", "Оюутны тоо", "Оюутны тоо", "Гараг", "Он, сар, өдөр", "Цаг", "Танхимд цаасаар\nАм шалгалт\nМүүдлэ", "Танхим"];
const aoa: unknown[][] = [
  [],
  ["", "", "БАТЛАВ:", "БАКАЛАВРЫН СУРГАЛТ, СУДАЛГАА ХАРИУЦСАН ПРОРЕКТОР", "", "", "", "", "", "Б.МӨНХЗАЯА /Ph.D/"],
  [],
  ["", "", "2026-2027 ОНЫ НАМРЫН УЛИРЛЫН ЭЦСИЙН ШАЛГАЛТЫН ХУВААРЬ"],
  [],
  H,
  ["", 1, "Б.ПҮРЭВДОРЖ", "PHE141", "ГАР БӨМБӨГ", 646, 23, 75, "Мягмар", "2026.12.08", "07:40 09:30", "Ам шалгалт", "БТЗаал"],
  ["", 2, "Б.ПҮРЭВДОРЖ", "PHE141", "ГАР БӨМБӨГ", 647, 26, "", "", "", "09:40 11:30", "Ам шалгалт", ""], // date/room merged from the row above
  ["", 4, "Б.ПҮРЭВДОРЖ", "PHE142", "САГСАН БӨМБӨГ", 651, 23, 49, "Мягмар", "2026.12.08", "14:20 16:10", "Ам шалгалт", "БТЗаал"],
  ["", "", "", "", "", "", 794, 794], // subtotal row
  ["", 9, "Б.ПҮРЭВДОРЖ", "PHE142", "САГСАН БӨМБӨГ", 653, 26, "", "Баасан", "2026.12.11", "14:20 16:10", "Ам шалгалт", "БТЗаал"],
  ["", 200, "Л.АРИУНАА", "MAT115", "ХЭРЭГЛЭЭНИЙ МАТЕМАТИК", "1-637", 30, 30, "Баасан", "2026.12.18", "09:20 10:50", "Танхимд мүүдлэ", "C506"],
  ["", 201, "Л.АРИУНАА", "MAT115", "ХЭРЭГЛЭЭНИЙ МАТЕМАТИК", "1-612", 32, 32, "Мягмар", "2026.12.15", "13:00-14:30", "Танхимд цаасаар", "Ам танхим"],
  ["", 300, "Ц.ГҮНДЭГМАА", "DBM121", "ӨГӨГДЛИЙН САНГИЙН ҮНДЭС", "1-416", 28, 28, "Пүрэв", "2026.12.17", "07:40 09:10", "Мүүдлэ, teams/цахим", ""],
];
const ws = XLSX.utils.aoa_to_sheet(aoa);
// Row 7–8 (0-based 6–7): date J and room M merged vertically, like the real file.
ws["!merges"] = [
  { s: { r: 6, c: 9 }, e: { r: 7, c: 9 } },
  { s: { r: 6, c: 12 }, e: { r: 7, c: 12 } },
  { s: { r: 6, c: 8 }, e: { r: 7, c: 8 } },
];
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, "2026-2027 оны намрын улирал");
const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;

const rows = await parseScheduleBuffer(buf);
assert.equal(rows.length, 7, `7 exam rows (got ${rows.length}: ${rows.map((r) => r.code + "/" + r.grp).join(", ")})`);
const by = (code: string, grp: string) => rows.find((r) => r.code === code && r.grp === grp)!;

assert.deepEqual(
  (({ raw, ...r }) => r)(by("PHE141", "646")),
  { code: "PHE141", name: "ГАР БӨМБӨГ", grp: "646", date: "2026-12-08", time: "07:40", end: "09:30", room: "БТЗаал", mode: "Ам шалгалт", teacher: "Б.ПҮРЭВДОРЖ" }
);
const merged = by("PHE141", "647");
assert.equal(merged.date, "2026-12-08", "merged date filled");
assert.equal(merged.room, "БТЗаал", "merged room filled");
assert.equal(merged.time, "09:40");
assert.equal(by("PHE142", "653").date, "2026-12-11");
const mat = by("MAT115", "1-637");
assert.deepEqual([mat.date, mat.time, mat.end, mat.room, mat.mode], ["2026-12-18", "09:20", "10:50", "C506", "Танхимд мүүдлэ"]);
assert.equal(by("MAT115", "1-612").end, "14:30", "dash-separated range");
assert.equal(by("DBM121", "1-416").mode, "Мүүдлэ, teams/цахим");
assert.ok(!rows.some((r) => !r.code), "title/subtotal rows skipped");

assert.deepEqual(parseTimeRange("07:40 09:30"), ["07:40", "09:30"]);
assert.deepEqual(parseTimeRange("7.40–9.30"), ["07:40", "09:30"]);
assert.deepEqual(parseTimeRange("13:00"), ["13:00", ""]);
console.log("schedule-xlsx: all assertions passed");
