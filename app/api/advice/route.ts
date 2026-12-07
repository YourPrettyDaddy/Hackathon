import { addEvent, db, notify, PUB } from "@/lib/db";
import { bad, id, route, text } from "@/lib/api";
import { makeSlots } from "@/lib/advice-slots";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const today = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10); // Ulaanbaatar date
const nowTime = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(11, 16); // Ulaanbaatar time
const addDays = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);
/** A slot is taken while a request for it is pending or accepted. */
const TAKEN = "EXISTS (SELECT 1 FROM advice_requests r2 WHERE r2.slot_id = s.id AND r2.status IN ('pending','accepted'))";
const SLOT_DAYS = 14; // students see open slots this far ahead

/** The other person on a request, under names that don't clash with the request's own `id`. */
const OTHER = "u.id AS person_id, u.username, u.student_code, u.avatar, u.role";

type Request = { id: number; student_id: number; mentor_id: number; course: string; topic: string; date: string; start_time: string; status: string; slot_id: number | null };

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
  // Open slots per mentor (next SLOT_DAYS days, not past, not taken).
  const open = db
    .prepare(
      `SELECT s.id, s.mentor_id, s.date, s.start_time, s.end_time FROM advice_slots s
       WHERE s.date BETWEEN @today AND @until AND (s.date > @today OR s.start_time > @now) AND NOT ${TAKEN}
       ORDER BY s.date, s.start_time`
    )
    .all({ today: today(), until: addDays(today(), SLOT_DAYS), now: nowTime() }) as { id: number; mentor_id: number; date: string; start_time: string; end_time: string }[];
  const withSlots = (mentors as { id: number }[]).map((m) => ({ ...m, slots: open.filter((s) => s.mentor_id === m.id).map(({ mentor_id: _m, ...s }) => s) }));
  // My own upcoming slots (as a mentor), with who booked them.
  const mySlots = profile
    ? db
        .prepare(
          `SELECT s.id, s.date, s.start_time, s.end_time, r.id AS request_id, r.status AS request_status, u.username AS booked_by
           FROM advice_slots s
           LEFT JOIN advice_requests r ON r.slot_id = s.id AND r.status IN ('pending','accepted')
           LEFT JOIN users u ON u.id = r.student_id
           WHERE s.mentor_id = ? AND s.date >= ? ORDER BY s.date, s.start_time LIMIT 300`
        )
        .all(user.id, today())
    : [];
  return { profile, mentors: withSlots, mine, incoming, mySlots, isTeacher: user.role === "teacher" };
});

/**
 * action "slots":   open bookable time slots    { date, from, to, length, weeks }
 * action "slot-delete": remove one of my free slots { id }
 * action "profile": become / update a mentor    { subjects, hours, room }
 * action "stop":    stop being a mentor
 * action "request": ask a mentor for a time      { mentorId, course, topic, slotId } or { …, date, start }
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

  if (body.action === "slots") {
    if (!db.prepare("SELECT 1 FROM mentors WHERE user_id = ?").get(user.id)) bad("Эхлээд ментор профайлаа бөглөнө үү.");
    const slots = makeSlots(
      { date: text(body.date, 10), from: text(body.from, 5), to: text(body.to, 5), length: Number(body.length), weeks: Number(body.weeks) },
      today()
    );
    if (typeof slots === "string") bad(slots);
    const ins = db.prepare("INSERT OR IGNORE INTO advice_slots (mentor_id, date, start_time, end_time) VALUES (?,?,?,?)");
    let added = 0;
    db.transaction(() => {
      for (const s of slots) added += Number(ins.run(user.id, s.date, s.start, s.end).changes);
    })();
    return { added, skipped: slots.length - added };
  }

  if (body.action === "slot-delete") {
    const info = db.prepare(`DELETE FROM advice_slots AS s WHERE s.id = ? AND s.mentor_id = ? AND NOT ${TAKEN}`).run(id(body.id), user.id);
    if (!Number(info.changes)) bad("Захиалсан цагийг устгах боломжгүй — эхлээд хүсэлтэд хариулна уу.", 409);
    return;
  }

  if (body.action === "stop") {
    db.prepare("DELETE FROM mentors WHERE user_id = ?").run(user.id);
    return;
  }

  if (body.action === "request") {
    const mentorId = id(body.mentorId);
    const course = text(body.course, 80);
    let date = text(body.date, 10);
    let start = text(body.start, 5);
    if (mentorId === user.id) bad("Өөрөөсөө цаг авах боломжгүй.");
    if (!db.prepare("SELECT 1 FROM mentors WHERE user_id = ?").get(mentorId)) bad("Зөвлөх олдсонгүй.", 404);
    if (!course) bad("Хичээл, сэдвээ бичнэ үү.");
    const slotId = body.slotId != null ? id(body.slotId) : null;
    // Booking a slot: check and insert in one transaction so two students can't take the same time.
    const info = db.transaction(() => {
      if (slotId) {
        const s = db
          .prepare(`SELECT s.date, s.start_time FROM advice_slots s WHERE s.id = ? AND s.mentor_id = ? AND NOT ${TAKEN}`)
          .get(slotId, mentorId) as { date: string; start_time: string } | undefined;
        if (!s) bad("Энэ цагийг өөр оюутан аль хэдийн авсан байна. Өөр цаг сонгоно уу.", 409);
        date = s.date;
        start = s.start_time;
      }
      if (!DATE_RE.test(date) || date < today() || (date === today() && start <= nowTime())) bad("Ирээдүйн цаг сонгоно уу.");
      if (!TIME_RE.test(start)) bad("Цагаа сонгоно уу.");
      return db
        .prepare("INSERT INTO advice_requests (student_id, mentor_id, course, topic, date, start_time, slot_id) VALUES (?,?,?,?,?,?,?)")
        .run(user.id, mentorId, course, text(body.topic, 500), date, start, slotId);
    })();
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
      const end = r.slot_id ? ((db.prepare("SELECT end_time FROM advice_slots WHERE id = ?").get(r.slot_id) as { end_time: string } | undefined)?.end_time ?? "") : "";
      const note = [r.topic, reply].filter(Boolean).join("\n");
      db.transaction(() => {
        db.prepare("UPDATE advice_requests SET status = 'accepted', reply = ? WHERE id = ?").run(reply, r.id);
        addEvent(r.student_id, { title: `Зөвлөгөө: ${r.course} — ${user.username}`, date: r.date, start: r.start_time, end, location: room, note });
        addEvent(user.id, { title: `Зөвлөгөө: ${r.course} — ${student.username}`, date: r.date, start: r.start_time, end, location: room, note });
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
