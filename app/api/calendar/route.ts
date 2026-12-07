import { addClass, addEvent, db, listClasses, listEvents, matchExams } from "@/lib/db";
import { bad, id, route, text } from "@/lib/api";
import { refreshTerm } from "@/lib/infosys-term";

export const GET = route(({ user }) => ({
  classes: listClasses(user.id),
  events: listEvents(user.id),
  scheduleRows: (db.prepare("SELECT COUNT(*) AS n FROM exam_schedule").get() as { n: number }).n,
}));

/**
 * body.class    → add a weekly class
 * body.event    → add a dated event (exam day, deadline, …)
 * body.schedule → replace the school-wide exam schedule with rows parsed from the Excel file
 * body.match    → find this student's exams in that schedule and add them to the calendar
 */
export const POST = route(({ user, body }) => {
  if (body.class) {
    const r = addClass(user.id, body.class);
    if (typeof r === "string") bad(r);
    return { id: r };
  }
  if (body.event) {
    const r = addEvent(user.id, body.event);
    if (typeof r === "string") bad(r);
    return { id: r };
  }
  if (Array.isArray(body.schedule)) {
    const rows = (body.schedule as Record<string, unknown>[]).slice(0, 20_000);
    if (!rows.length) bad("Файлаас шалгалтын мөр олдсонгүй.");
    const ins = db.prepare("INSERT INTO exam_schedule (code, name, grp, date, time, end_time, room, mode, teacher, raw) VALUES (?,?,?,?,?,?,?,?,?,?)");
    db.transaction(() => {
      db.prepare("DELETE FROM exam_schedule").run();
      for (const r of rows)
        ins.run(text(r.code, 20).toUpperCase(), text(r.name, 200), text(String(r.grp ?? ""), 30), text(r.date, 10), text(r.time, 5),
          text(r.end, 5), text(r.room, 60), text(r.mode, 60), text(r.teacher, 80), text(r.raw, 600));
    })();
    // The importer's infosys timetable now ends before their first final (unless they set the term by hand).
    const term = refreshTerm(user.id);
    return { imported: rows.length, term };
  }
  if (body.match) return matchExams(user.id);
  bad("Буруу хүсэлт.");
});

export const DELETE = route(({ user, body }) => {
  const table = body.type === "class" ? "classes" : "events";
  db.prepare(`DELETE FROM ${table} WHERE id = ? AND user_id = ?`).run(id(body.id), user.id);
});
