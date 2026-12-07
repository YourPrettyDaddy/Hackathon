import { addEvent, db, notify, PUB } from "@/lib/db";
import { bad, id, route, text } from "@/lib/api";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const today = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10); // Ulaanbaatar date

/** The other person on a request, under names that don't clash with the request's own `id`. */
const OTHER = "u.id AS person_id, u.username, u.student_code, u.avatar, u.role";

type Request ={ id: number; student_id: number; mentor_id: number; course: string; topic: string; date: string; start_time: string; status: string };

/**
 * Mentors (teachers and students who signed up as mentors), the requests I sent,
 * and — when I am a mentor — the requests sent to me.
 */
export const GET = route(({ user }) => {
  const profile = db.prepare("SELECT subjects, hours, room FROM mentors WHERE user_id = ?").get(user.id) ?? null;
  const mentors = db
    .prepare(`SELECT ${PUB}, m.subjects, m.hours, m.room FROM mentors m JOIN users u ON u.id = m.user_id WHERE u.id <> ? ORDER BY u.role DESC, u.username`)
    .all(user.id);
  const mine = db
    .prepare(`SELECT r.*, ${OTHER} FROM advice_requests r JOIN users u ON u.id = r.mentor_id WHERE r.student_id = ? AND r.status <> 'cancelled' ORDER BY r.date DESC, r.start_time DESC LIMIT 30`)
    .all(user.id);
  const incoming = profile
    ? db
        .prepare(`SELECT r.*, ${OTHER} FROM advice_requests r JOIN users u ON u.id = r.student_id WHERE r.mentor_id = ? AND r.status IN ('pending','accepted') AND r.date >= ? ORDER BY r.status = 'pending' DESC, r.date, r.start_time`)
        .all(user.id, today())
    : [];
  return { profile, mentors, mine, incoming };
});

/**
 * action "profile": become / update a mentor    { subjects, hours, room }
 * action "stop":    stop being a mentor
 * action "request": ask a mentor for a time      { mentorId, course, topic, date, start }
 * action "answer":  mentor accepts or declines   { id, accept, reply }
 * action "cancel":  student withdraws a request  { id }
 */
export const POST = route(({ user, body }) => {
  if (body.action === "profile") {
    const subjects = text(body.subjects, 200);
    if (!subjects) bad("Зөвлөх хичээл, сэдвээ бичнэ үү.");
    db.prepare(
      "INSERT INTO mentors (user_id, subjects, hours, room) VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET subjects = excluded.subjects, hours = excluded.hours, room = excluded.room"
    ).run(user.id, subjects, text(body.hours, 120), text(body.room, 60));
    return;
  }

  if (body.action === "stop") {
    db.prepare("DELETE FROM mentors WHERE user_id = ?").run(user.id);
    return;
  }

  if (body.action === "request") {
    const mentorId = id(body.mentorId);
    const course = text(body.course, 80);
    const date = text(body.date, 10);
    const start = text(body.start, 5);
    if (mentorId === user.id) bad("Өөрөөсөө цаг авах боломжгүй.");
    if (!db.prepare("SELECT 1 FROM mentors WHERE user_id = ?").get(mentorId)) bad("Зөвлөх олдсонгүй.", 404);
    if (!course) bad("Хичээл, сэдвээ бичнэ үү.");
    if (!DATE_RE.test(date) || date < today()) bad("Өнөөдрөөс хойших огноо сонгоно уу.");
    if (!TIME_RE.test(start)) bad("Цагаа сонгоно уу.");
    const info = db
      .prepare("INSERT INTO advice_requests (student_id, mentor_id, course, topic, date, start_time) VALUES (?,?,?,?,?,?)")
      .run(user.id, mentorId, course, text(body.topic, 500), date, start);
    notify(mentorId, `${user.username} ${date} ${start}-д «${course}»-ийн талаар зөвлөгөө авах хүсэлт илгээлээ.`, "/advice");
    return { id: Number(info.lastInsertRowid) };
  }

  if (body.action === "answer") {
    const r = db.prepare("SELECT * FROM advice_requests WHERE id = ? AND mentor_id = ? AND status = 'pending'").get(id(body.id), user.id) as Request | undefined;
    if (!r) bad("Хүсэлт олдсонгүй.", 404);
    const reply = text(body.reply, 300);
    if (body.accept) {
      const student = db.prepare("SELECT username FROM users WHERE id = ?").get(r.student_id) as { username: string };
      const room = (db.prepare("SELECT room FROM mentors WHERE user_id = ?").get(user.id) as { room: string } | undefined)?.room ?? "";
      const note = [r.topic, reply].filter(Boolean).join("\n");
      db.transaction(() => {
        db.prepare("UPDATE advice_requests SET status = 'accepted', reply = ? WHERE id = ?").run(reply, r.id);
        addEvent(r.student_id, { title: `Зөвлөгөө: ${r.course} — ${user.username}`, date: r.date, start: r.start_time, location: room, note });
        addEvent(user.id, { title: `Зөвлөгөө: ${r.course} — ${student.username}`, date: r.date, start: r.start_time, location: room, note });
      })();
      notify(r.student_id, `${user.username} ${r.date} ${r.start_time}-ийн зөвлөгөөний хүсэлтийг зөвшөөрлөө.${reply ? ` «${reply}»` : ""}`, "/advice");
    } else {
      db.prepare("UPDATE advice_requests SET status = 'declined', reply = ? WHERE id = ?").run(reply, r.id);
      notify(r.student_id, `${user.username} ${r.date} ${r.start_time}-ийн зөвлөгөөний хүсэлтэд татгалзлаа.${reply ? ` «${reply}»` : ""}`, "/advice");
    }
    return;
  }

  if (body.action === "cancel") {
    const info = db.prepare("UPDATE advice_requests SET status = 'cancelled' WHERE id = ? AND student_id = ? AND status = 'pending'").run(id(body.id), user.id);
    if (!info.changes) bad("Хүсэлт олдсонгүй.", 404);
    return;
  }

  bad("Буруу хүсэлт.");
});
