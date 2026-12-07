// Run: node scripts/test-match-exams.ts   (uses a throwaway SQLite file)
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "hub-match-")), "t.sqlite3");
process.env.DATABASE_PATH = file;
const { db, addClass, matchExams, listEvents } = await import("../lib/db.ts");

const mk = (email: string) =>
  Number(db.prepare("INSERT INTO users (username, email, password_hash) VALUES ('t', ?, 'x')").run(email).lastInsertRowid);
const infosysUser = mk("a@t.mn");
const manualUser = mk("b@t.mn");

// Real rows from the 2026-27 autumn final-exam schedule (MAT115 has many groups on different days).
const ins = db.prepare("INSERT INTO exam_schedule (code, name, grp, date, time, end_time, room, mode, teacher) VALUES (?,?,?,?,?,?,?,?,?)");
ins.run("MAT115", "ХЭРЭГЛЭЭНИЙ МАТЕМАТИК", "1-637", "2026-12-18", "09:20", "10:50", "C506", "Танхимд мүүдлэ", "Л.АРИУНАА");
ins.run("MAT115", "ХЭРЭГЛЭЭНИЙ МАТЕМАТИК", "1-612", "2026-12-15", "13:00", "14:30", "Ам танхим", "Танхимд цаасаар", "Ч.НАРАНЧИМЭГ");
ins.run("PHE142", "САГСАН БӨМБӨГ", "653", "2026-12-11", "14:20", "16:10", "БТЗаал", "Ам шалгалт", "Б.ПҮРЭВДОРЖ");
ins.run("ECO201", "МИКРО", "", "2026-12-21", "14:00", "", "210", "", ""); // single slot, no group column

addClass(infosysUser, { title: "Хэрэглээний математик", code: "MAT115", weekday: 1, start: "11:40", end: "12:30", group: "1-637" }, "infosys");
addClass(infosysUser, { title: "Хэрэглээний математик", code: "MAT115", weekday: 5, start: "09:40", end: "11:30", group: "1-637" }, "infosys");
addClass(infosysUser, { title: "Сагсан бөмбөг", code: "PHE142", weekday: 5, start: "14:20", end: "16:10", group: 653 }, "infosys");
addClass(manualUser, { title: "Математик", code: "MAT115", weekday: 1, start: "08:00", end: "09:30" });
addClass(manualUser, { title: "Микро", code: "ECO201", weekday: 2, start: "08:00", end: "09:30" });

const a = matchExams(infosysUser);
assert.deepEqual(a.ambiguous, []);
assert.deepEqual(a.added.map((x) => [x.date, x.time]).sort(), [["2026-12-11", "14:20"], ["2026-12-18", "09:20"]], "only the student's own groups");
const ev = listEvents(infosysUser).find((e) => e.date === "2026-12-18")!;
assert.deepEqual([ev.start_time, ev.end_time, ev.location, ev.kind], ["09:20", "10:50", "C506", "exam"]);
assert.match(ev.note, /Танхимд мүүдлэ · Групп 1-637/);
assert.equal(matchExams(infosysUser).added.length, 0, "idempotent");

const b = matchExams(manualUser);
assert.deepEqual(b.ambiguous, ["MAT115"], "several groups, unknown group → skipped, not flooded");
assert.deepEqual(b.added.map((x) => x.date), ["2026-12-21"], "single-slot course still matched without a group");

fs.rmSync(path.dirname(file), { recursive: true, force: true });
console.log("matchExams: all assertions passed");
