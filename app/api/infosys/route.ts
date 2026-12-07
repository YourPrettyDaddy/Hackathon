import { addClass, db } from "@/lib/db";
import { ApiError, bad, route, text } from "@/lib/api";
import { getSchedule, getSemesters, getToken, InfosysError, login, seal, unseal, type Semester } from "@/lib/infosys";
import { slotsToClasses } from "@/lib/infosys-map";

type Link = {
  enc_cookie: string; semesters: string; student_code: string; student_name: string; profession: string;
  last_sync: string | null; last_semester: number | null; connected_at: string;
};

const getLink = (userId: number) => db.prepare("SELECT * FROM infosys_links WHERE user_id = ?").get(userId) as Link | undefined;

function status(userId: number) {
  const l = getLink(userId);
  if (!l) return { connected: false as const };
  const imported = (db.prepare("SELECT COUNT(*) AS n FROM classes WHERE user_id = ? AND source = 'infosys'").get(userId) as { n: number }).n;
  return {
    connected: true as const,
    studentCode: l.student_code, name: l.student_name, profession: l.profession,
    semesters: JSON.parse(l.semesters) as Semester[],
    lastSync: l.last_sync, lastSemester: l.last_semester, imported,
  };
}

/** Maps upstream failures to user-facing errors; an expired session drops the stored link. */
async function guard<T>(userId: number, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof InfosysError) {
      if (e.kind === "expired") db.prepare("DELETE FROM infosys_links WHERE user_id = ?").run(userId);
      throw new ApiError(e.message, e.kind === "upstream" ? 502 : e.kind === "auth" ? 400 : 409);
    }
    throw e;
  }
}

export const GET = route(({ user }) => status(user.id));

/**
 * { action: "connect", username, password } → sign in to infosys, keep only the sealed session cookie
 * { action: "sync", semesterId? }             → replace this user's infosys classes with that semester's timetable
 *                                               (no semesterId: newest semester that actually has lessons)
 */
export const POST = route(async ({ user, body }) => {
  if (body.action === "connect") {
    const username = text(body.username, 80);
    const password = typeof body.password === "string" ? body.password.slice(0, 200) : "";
    if (!username || !password) bad("infosys-ийн нэвтрэх нэр, нууц үгээ оруулна уу.");
    return guard(user.id, async () => {
      const cookie = await login(username, password);
      const semesters = await getSemesters(cookie);
      db.prepare(
        `INSERT INTO infosys_links (user_id, enc_cookie, semesters) VALUES (?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET enc_cookie = excluded.enc_cookie, semesters = excluded.semesters, connected_at = datetime('now')`
      ).run(user.id, seal(cookie), JSON.stringify(semesters));
      return status(user.id);
    });
  }

  if (body.action === "sync") {
    const link = getLink(user.id);
    if (!link) bad("Эхлээд infosys-тэй холбогдоно уу.", 409);
    return guard(user.id, async () => {
      let cookie: string;
      try {
        cookie = unseal(link.enc_cookie);
      } catch {
        throw new InfosysError("infosys холболтыг уншиж чадсангүй. Дахин холбогдоно уу.", "expired");
      }
      const t = await getToken(cookie);
      const semesters: Semester[] = JSON.parse(link.semesters);
      const wanted = body.semesterId != null ? Number(body.semesterId) : null;
      if (wanted != null && !semesters.some((s) => s.id === wanted)) bad("Улирал олдсонгүй.");

      const order = wanted != null ? [wanted] : semesters.map((s) => s.id);
      let picked = order[0];
      let sched = await getSchedule(t.token, picked);
      for (const id of order.slice(1)) {
        if (sched.data.length) break;
        picked = id;
        sched = await getSchedule(t.token, id);
      }

      const rows = slotsToClasses(sched);
      let replaced = 0;
      db.transaction(() => {
        db.prepare("DELETE FROM classes WHERE user_id = ? AND source = 'infosys'").run(user.id);
        if (rows.length) {
          // infosys is the official timetable: drop hand-added classes for the same course,
          // or that overlap an imported slot, so the week doesn't show the same lesson twice.
          const byCode = db.prepare("DELETE FROM classes WHERE user_id = ? AND source = 'manual' AND code <> '' AND UPPER(code) = ?");
          const byTime = db.prepare("DELETE FROM classes WHERE user_id = ? AND source = 'manual' AND weekday = ? AND start_time < ? AND end_time > ?");
          for (const code of new Set(rows.map((r) => r.code.toUpperCase()))) replaced += byCode.run(user.id, code).changes;
          for (const r of rows) replaced += byTime.run(user.id, r.weekday, r.end, r.start).changes;
        }
        for (const r of rows) addClass(user.id, r, "infosys");
        db.prepare(
          `UPDATE infosys_links SET enc_cookie = ?, student_code = ?, student_name = ?, profession = ?,
             last_sync = datetime('now'), last_semester = ? WHERE user_id = ?`
        ).run(seal(t.cookie), text(sched.studentCode, 20), text(sched.name, 80), text(sched.profession, 120), picked, user.id);
      })();
      return {
        ...status(user.id),
        semesterId: picked,
        semesterName: semesters.find((s) => s.id === picked)?.semesterName ?? "",
        added: rows.length,
        replaced,
        lessons: (sched.myCurrentLessons ?? []).map((l) => ({ code: l.lessonCode, name: l.lessonName, credit: l.credit ?? null })),
      };
    });
  }

  bad("Буруу хүсэлт.");
});

/** Disconnect. body.removeClasses also clears the imported timetable. */
export const DELETE = route(({ user, body }) => {
  db.prepare("DELETE FROM infosys_links WHERE user_id = ?").run(user.id);
  if (body.removeClasses) db.prepare("DELETE FROM classes WHERE user_id = ? AND source = 'infosys'").run(user.id);
  return { connected: false };
});
