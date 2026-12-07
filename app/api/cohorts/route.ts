import { addEvent, db, notify, PUB } from "@/lib/db";
import { bad, id, route, text } from "@/lib/api";

function ownCohort(cohortId: number, teacherId: number) {
  const c = db.prepare("SELECT id, name FROM cohorts WHERE id = ? AND teacher_id = ?").get(cohortId, teacherId) as { id: number; name: string } | undefined;
  if (!c) bad("Анги олдсонгүй.", 404);
  return c;
}

/** Teacher: the classes they run, with members and appointed exams. */
export const GET = route(({ user }) => {
  if (user.role !== "teacher") return { cohorts: [] };
  const cohorts = db.prepare("SELECT id, name FROM cohorts WHERE teacher_id = ? ORDER BY id DESC").all(user.id) as { id: number; name: string }[];
  const members = db.prepare(`SELECT ${PUB} FROM cohort_members cm JOIN users u ON u.id = cm.user_id WHERE cm.cohort_id = ? ORDER BY u.username`);
  const exams = db.prepare("SELECT id, title, date, start_time, end_time, location, note FROM exams WHERE cohort_id = ? ORDER BY date DESC");
  return { cohorts: cohorts.map((c) => ({ ...c, members: members.all(c.id), exams: exams.all(c.id) })) };
});

/**
 * action "create":  new class            { name }
 * action "add":     add a student        { cohortId, code }
 * action "exam":    appoint an exam      { cohortId, title, date, start, end, location, note }
 */
export const POST = route(({ user, body }) => {
  if (user.role !== "teacher") bad("Зөвхөн багш энэ үйлдлийг хийнэ.", 403);

  if (body.action === "create") {
    const name = text(body.name, 60);
    if (!name) bad("Ангийн нэр оруулна уу.");
    const info = db.prepare("INSERT INTO cohorts (teacher_id, name) VALUES (?, ?)").run(user.id, name);
    return { id: Number(info.lastInsertRowid) };
  }

  const cohort = ownCohort(id(body.cohortId), user.id);

  if (body.action === "add") {
    const code = text(body.code, 20).toUpperCase();
    const student = db.prepare("SELECT id FROM users WHERE student_code = ?").get(code) as { id: number } | undefined;
    if (!student) bad(`«${code}» кодтой оюутан бүртгэлгүй байна.`, 404);
    const info = db.prepare("INSERT OR IGNORE INTO cohort_members (cohort_id, user_id) VALUES (?, ?)").run(cohort.id, student.id);
    if (!info.changes) bad("Энэ оюутан аль хэдийн ангид байна.");
    notify(student.id, `${user.username} таныг «${cohort.name}» ангид нэмлээ.`, "/feed");
    return;
  }

  if (body.action === "exam") {
    const members = db.prepare("SELECT user_id FROM cohort_members WHERE cohort_id = ?").all(cohort.id) as { user_id: number }[];
    const event = { title: text(body.title, 200), date: body.date, start: body.start, end: body.end, location: body.location, note: text(body.note, 500), kind: "exam" };
    const appoint = db.transaction(() => {
      // Validate once through the teacher's own calendar entry, then fan out to every student.
      const info = db
        .prepare("INSERT INTO exams (cohort_id, teacher_id, title, date, start_time, end_time, location, note) VALUES (?,?,?,?,?,?,?,?)")
        .run(cohort.id, user.id, event.title, String(event.date), text(body.start, 5), text(body.end, 5), text(body.location, 80), event.note);
      const examId = Number(info.lastInsertRowid);
      const own = addEvent(user.id, { ...event, title: `${event.title} (${cohort.name})` }, examId);
      if (typeof own === "string") bad(own);
      for (const m of members) {
        addEvent(m.user_id, event, examId);
        notify(m.user_id, `${user.username} «${cohort.name}» ангид шалгалт товлолоо: ${event.title}, ${event.date}${body.start ? " " + body.start : ""}`, "/calendar");
      }
      return examId;
    });
    return { id: appoint(), notified: members.length };
  }
  bad("Буруу хүсэлт.");
});

/** Remove a student (body.userId), cancel an exam (body.examId), or delete the class. */
export const DELETE = route(({ user, body }) => {
  const cohort = ownCohort(id(body.cohortId), user.id);
  if (body.userId) db.prepare("DELETE FROM cohort_members WHERE cohort_id = ? AND user_id = ?").run(cohort.id, id(body.userId));
  else if (body.examId) {
    const exam = db.prepare("SELECT title FROM exams WHERE id = ? AND cohort_id = ?").get(id(body.examId), cohort.id) as { title: string } | undefined;
    if (!exam) bad("Шалгалт олдсонгүй.", 404);
    for (const m of db.prepare("SELECT user_id FROM cohort_members WHERE cohort_id = ?").all(cohort.id) as { user_id: number }[])
      notify(m.user_id, `«${cohort.name}» ангийн шалгалт цуцлагдлаа: ${exam.title}`, "/calendar");
    db.prepare("DELETE FROM exams WHERE id = ?").run(body.examId); // cascades to students' calendar events
  } else db.prepare("DELETE FROM cohorts WHERE id = ?").run(cohort.id);
});
