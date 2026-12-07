// Run: node scripts/test-infosys-map.ts
// Fixture = shape of the real backinfo response for 2026-27 autumn (semester 790), captured 2026-12-07.
import assert from "node:assert/strict";
import { slotsToClasses, slotKind, sentenceCase, type InfosysSchedule } from "../lib/infosys-map.ts";

const slot = (dayId: number, mglName: string, startTime: string, finishTime: string, lessonCode: string, lessonGroupCode: string, fullNameL: string, buildingNameAbb: string | null, roomNumber: string | null) =>
  ({ dayId, mglName, startTime, finishTime, lessonCode, lessonGroupCode, fullNameL, buildingNameAbb, roomNumber });

const fixture: InfosysSchedule = {
  studentCode: "B26FA0000", name: "Б.Тест", profession: "Мэдээллийн систем",
  data: [
    slot(1, "Даваа", "10:40", "11:30", "HSS241", "HSS241-Лекц", "Д.ЦОГЗОЛСҮРЭН", null, null),
    slot(1, "Даваа", "11:40", "12:30", "MAT115", "MAT115-Лекц", "Л.АРИУНАА", null, null),
    slot(3, "Лхагва", "07:40", "10:30", "KOR111", "787", "Д.Нямтөмөр", "B", "B303"),
    slot(3, "Лхагва", "14:20", "17:10", "BUS126", "1-323", "Б.БАЯРЦЭЦЭГ", "C", "C503"),
    slot(4, "Пүрэв", "07:40", "10:30", "DBM121", "1-416", "Ц.ГҮНДЭГМАА", "C", "C206"),
    slot(4, "Пүрэв", "10:40", "13:30", "APL121", "1-409", "А.Бямбабаяр", "C", "C207"),
    slot(5, "Баасан", "09:40", "11:30", "MAT115", "1-637", "Л.АРИУНАА", "C", "C506"),
    slot(5, "Баасан", "11:40", "13:30", "HSS241", "614", "Г.УЯНГА", null, null),
    slot(5, "Баасан", "14:20", "16:10", "PHE142", "653", "Б.ПҮРЭВДОРЖ", "C", "БТЗаал"),
    slot(5, "Баасан", "14:20", "16:10", "PHE142", "653", "Б.ПҮРЭВДОРЖ", "C", "БТЗаал"), // duplicate must collapse
  ],
  myCurrentLessons: [
    { lessonCode: "BUS126", lessonName: "БИЗНЕСИЙН ҮНДЭС", lessonGroupCode: "1-323", credit: 3, isOnline: false },
    { lessonCode: "DBM121", lessonName: "ӨГӨГДЛИЙН САНГИЙН ҮНДЭС", lessonGroupCode: "1-416", credit: 3, isOnline: false },
    { lessonCode: "APL121", lessonName: "АЛГОРИТМ, ПРОГРАМЧЛАЛЫН ХЭЛ", lessonGroupCode: "1-409", credit: 3, isOnline: false },
    { lessonCode: "MAT115", lessonName: "ХЭРЭГЛЭЭНИЙ МАТЕМАТИК", lessonGroupCode: "1-637", credit: 3, isOnline: false },
    { lessonCode: "HSS241", lessonName: "ФИЛОСОФИ", lessonGroupCode: "614", credit: 3, isOnline: true },
    { lessonCode: "KOR111", lessonName: "Солонгос хэл", lessonGroupCode: "787", credit: 3, isOnline: false },
    { lessonCode: "PHE142", lessonName: "САГСАН БӨМБӨГ", lessonGroupCode: "653", credit: 1, isOnline: false },
  ],
};

const out = slotsToClasses(fixture);
assert.equal(out.length, 9, "9 unique slots");
assert.deepEqual(out.map((c) => c.weekday), [1, 1, 3, 3, 4, 4, 5, 5, 5], "sorted by day");
assert.deepEqual(out[0], { title: "Философи", code: "HSS241", kind: "lecture", weekday: 1, start: "10:40", end: "11:30", room: "Цахим", teacher: "Д.ЦОГЗОЛСҮРЭН", group: "614" });
assert.equal(out.find((c) => c.code === "MAT115")!.group, "1-637", "registered group comes from myCurrentLessons");
const kor = out.find((c) => c.code === "KOR111")!;
assert.equal(kor.title, "Солонгос хэл");
assert.equal(kor.room, "B303");
assert.equal(kor.kind, "seminar");
assert.equal(out.find((c) => c.code === "BUS126")!.title, "Бизнесийн үндэс");
assert.equal(out.find((c) => c.code === "PHE142")!.room, "БТЗаал");
for (const c of out) {
  assert.match(c.start, /^\d{2}:\d{2}$/);
  assert.ok(c.end > c.start, `${c.code} end after start`);
}

assert.equal(slotKind("MAT115-Лекц"), "lecture");
assert.equal(slotKind("ЛАБ-2"), "lab");
assert.equal(slotKind(null), "seminar");
assert.equal(sentenceCase("ӨГӨГДЛИЙН САНГИЙН ҮНДЭС"), "Өгөгдлийн сангийн үндэс");

// Empty semester (e.g. 2026-27 spring before registration) and junk rows.
assert.deepEqual(slotsToClasses({ data: [], myCurrentLessons: [] }), []);
assert.deepEqual(slotsToClasses({ data: [{ dayId: 0, startTime: "", finishTime: "", lessonCode: "" }], myCurrentLessons: [] }), []);

console.log("infosys-map: all assertions passed");
for (const c of out) console.log(`  ${c.weekday} ${c.start}-${c.end} ${c.code} ${c.title} [${c.kind}] ${c.room} ${c.teacher}`);

// ---- term dates
import { defaultTerm, classOnDate } from "../lib/infosys-map.ts";
assert.deepEqual(defaultTerm("2026-2027, намрын улирал"), { from: "2026-09-01", to: "2026-12-21" }, "autumn = 16 weeks");
assert.deepEqual(defaultTerm("2026-2027, намрын улирал", ["2026-12-23", "2026-12-21", "bad"]), { from: "2026-09-01", to: "2026-12-20" }, "ends the day before the first final");
assert.deepEqual(defaultTerm("2026-2027, намрын улирал", ["2026-09-10"]), { from: "2026-09-01", to: "2026-12-21" }, "early exam ignored");
assert.deepEqual(defaultTerm("2026-2027, хаврын улирал"), { from: "2027-01-26", to: "2027-05-17" });
assert.deepEqual(defaultTerm("2025-2026, зуны улирал"), { from: "2026-06-15", to: "2026-07-19" }, "summer = 5 weeks");
assert.equal(defaultTerm("Something else"), null);
assert.equal(classOnDate({ valid_from: "2026-09-01", valid_to: "2026-12-20" }, "2026-12-20"), true);
assert.equal(classOnDate({ valid_from: "2026-09-01", valid_to: "2026-12-20" }, "2026-12-21"), false);
assert.equal(classOnDate({ valid_from: "2026-09-01", valid_to: "2026-12-20" }, "2026-08-31"), false);
assert.equal(classOnDate({}, "2030-01-01"), true, "manual classes are open-ended");
console.log("term dates: all assertions passed");
