import "server-only";
import { addClass, addEvent, db, listClasses, listEvents, matchExams, type User } from "./db";
import { draftFromAction } from "./doc-actions";
import { studentOf } from "./student";

const DAYS = ["", "Даваа", "Мягмар", "Лхагва", "Пүрэв", "Баасан", "Бямба", "Ням"];

/** What the assistant knows about this student: today's date, timetable, upcoming events. */
export function studentContext(user: User) {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const classes = listClasses(user.id);
  const events = listEvents(user.id).filter((e) => e.date >= today).slice(0, 40);
  const scheduleRows = (db.prepare("SELECT COUNT(*) AS n FROM exam_schedule").get() as { n: number }).n;
  const student = studentOf(user);
  return [
    `Өнөөдөр: ${today} (${DAYS[now.getDay() || 7]} гараг). Оюутны код: ${user.student_code ?? "—"}. Үүрэг: ${user.role === "teacher" ? "багш" : "оюутан"}.`,
    `Хичээлийн хуваарь (${classes.length}):`,
    ...(classes.length
      ? classes.map((c) => `- id=${c.id} ${DAYS[c.weekday]} ${c.start_time}-${c.end_time} ${c.code} ${c.title} [${c.kind}] ${c.room}`)
      : ["- (хоосон — оюутан хуваариа оруулаагүй)"]),
    `Ирэх үйл явдлууд (${events.length}):`,
    ...(events.length ? events.map((e) => `- id=${e.id} ${e.date} ${e.start_time} ${e.title} [${e.kind}] ${e.location}`) : ["- (алга)"]),
    `Сургуулийн шалгалтын хуваарь (Excel): ${scheduleRows ? `${scheduleRows} мөр оруулсан` : "оруулаагүй — «Календарь» цэснээс Excel файлаа оруулна"}.`,
    `Баримтад автоматаар орох профайл: нэр ${student.name || "—"}, код ${student.code || "—"}, хөтөлбөр ${student.program || "— (infosys холбоогүй)"}, курс ${student.course || "—"}, утас ${student.phone || "— (хоосон)"}.`,
  ].join("\n");
}

const BLOCK = /```action\s*([\s\S]*?)```/g;

/** Hide action blocks (also a half-streamed one) from text shown to the student. */
export const stripActions = (s: string) => s.replace(BLOCK, "").replace(/```action[\s\S]*$/, "").trimEnd();

/** Execute the action blocks of a finished answer. Returns one human-readable line per action. */
export function runActions(user: User, answer: string): string[] {
  const results: string[] = [];
  for (const m of answer.matchAll(BLOCK)) {
    let actions: unknown;
    try {
      actions = JSON.parse(m[1]);
    } catch {
      results.push("Үйлдлийг уншиж чадсангүй — дахин оролдоно уу.");
      continue;
    }
    for (const a of (Array.isArray(actions) ? actions : [actions]).slice(0, 40) as Record<string, unknown>[]) {
      if (!a || typeof a !== "object") continue;
      switch (a.type) {
        case "add_class": {
          const r = addClass(user.id, a);
          results.push(typeof r === "string" ? `Хичээл нэмэгдсэнгүй (${a.title ?? "?"}): ${r}` : `Хичээл нэмэгдлээ: ${a.title} — ${DAYS[Number(a.weekday)]} ${a.start}–${a.end}`);
          break;
        }
        case "add_event": {
          const r = addEvent(user.id, a);
          results.push(typeof r === "string" ? `Үйл явдал нэмэгдсэнгүй (${a.title ?? "?"}): ${r}` : `Календарьт нэмэгдлээ: ${a.title} — ${a.date}${a.start ? " " + a.start : ""}`);
          break;
        }
        case "delete_class":
        case "delete_event": {
          const table = a.type === "delete_class" ? "classes" : "events";
          const info = db.prepare(`DELETE FROM ${table} WHERE id = ? AND user_id = ?`).run(Number(a.id) || 0, user.id);
          results.push(info.changes ? "Календариас устгагдлаа." : "Устгах зүйл олдсонгүй.");
          break;
        }
        case "create_document": {
          // Only ever creates a private draft; the student reviews it in the editor before downloading.
          const today = new Date().toISOString().slice(0, 10);
          const d = draftFromAction(a, studentOf(user), today);
          if (typeof d === "string") {
            results.push(`Баримт үүссэнгүй: ${d}`);
            break;
          }
          const info = db.prepare("INSERT INTO docs (user_id, template, title, data) VALUES (?,?,?,?)").run(user.id, d.template, d.title, JSON.stringify(d.data));
          const docId = Number(info.lastInsertRowid);
          results.push(`Баримт бэлэн боллоо: **${d.title}** — [⬇ Word татах](/api/docs/download?id=${docId}) · [Засварлагчид нээх](/documents?open=${docId})`);
          break;
        }
        case "find_exams": {
          const { added, scheduleRows } = matchExams(user.id);
          if (!scheduleRows) results.push("Шалгалтын хуваарийн Excel файл оруулаагүй байна — «Календарь» цэснээс оруулна уу.");
          else if (!added.length) results.push("Таны хичээлүүдэд тохирох шинэ шалгалт хуваариас олдсонгүй.");
          else for (const e of added) results.push(`Шалгалт нэмэгдлээ: ${e.title} — ${e.date}${e.time ? " " + e.time : ""}`);
          break;
        }
      }
    }
  }
  return results;
}
