import { db, type User } from "@/lib/db";
import { bad, id, route, text } from "@/lib/api";
import { TEMPLATE_KEYS, type Student } from "@/lib/forms";

/** Auto-fill data for forms: profile + infosys (program) + course year derived from the student code. */
function studentOf(user: User): Student {
  const link = db.prepare("SELECT profession, student_name FROM infosys_links WHERE user_id = ?").get(user.id) as
    | { profession: string; student_name: string }
    | undefined;
  let course = "";
  const m = (user.student_code ?? "").match(/^[A-Z](\d{2})/i);
  if (m) {
    const now = new Date();
    const academicStart = now.getMonth() + 1 >= 8 ? now.getFullYear() : now.getFullYear() - 1;
    const n = academicStart - (2000 + Number(m[1])) + 1;
    if (n >= 1 && n <= 6) course = String(n);
  }
  return {
    name: link?.student_name || user.username,
    code: user.student_code ?? "",
    program: link?.profession ?? "",
    course,
    phone: user.phone ?? "",
    email: user.email,
  };
}

/**
 * GET ?id=1      → one document
 * GET ?catalog=1 → catalog data: usage per template (all students), my pins, auto-fill profile
 * GET            → my documents (registry)
 */
export const GET = route(({ user, req }) => {
  const u = new URL(req.url).searchParams;
  const docId = u.get("id");
  if (docId) {
    const doc = db.prepare("SELECT id, template, title, data, updated_at FROM docs WHERE id = ? AND user_id = ?").get(id(docId), user.id);
    if (!doc) bad("Баримт олдсонгүй.", 404);
    return { doc, student: studentOf(user) };
  }
  if (u.get("catalog")) {
    const usage = Object.fromEntries(
      (db.prepare("SELECT template, COUNT(*) AS n FROM docs GROUP BY template").all() as { template: string; n: number }[]).map((r) => [r.template, r.n])
    );
    const pins = (db.prepare("SELECT template FROM doc_pins WHERE user_id = ? ORDER BY created_at").all(user.id) as { template: string }[]).map((r) => r.template);
    return { usage, pins, student: studentOf(user) };
  }
  return { docs: db.prepare("SELECT id, template, title, updated_at FROM docs WHERE user_id = ? ORDER BY updated_at DESC").all(user.id) };
});

/** { template, title, data } → new document; { pin: key, on: bool } → pin/unpin in «Түгээмэл» */
export const POST = route(({ user, body }) => {
  if (typeof body.pin === "string") {
    if (!TEMPLATE_KEYS.includes(body.pin)) bad("Загвар буруу байна.");
    if (body.on) db.prepare("INSERT OR IGNORE INTO doc_pins (user_id, template) VALUES (?, ?)").run(user.id, body.pin);
    else db.prepare("DELETE FROM doc_pins WHERE user_id = ? AND template = ?").run(user.id, body.pin);
    return { ok: true };
  }
  if (!TEMPLATE_KEYS.includes(body.template)) bad("Загвар буруу байна.");
  const data = JSON.stringify(body.data ?? {});
  if (data.length > 600_000) bad("Баримт хэт том байна.");
  const info = db.prepare("INSERT INTO docs (user_id, template, title, data) VALUES (?,?,?,?)").run(user.id, body.template, text(body.title, 200) || "Нэргүй баримт", data);
  return { id: Number(info.lastInsertRowid) };
});

export const PUT = route(({ user, body }) => {
  const data = JSON.stringify(body.data ?? {});
  if (data.length > 600_000) bad("Баримт хэт том байна.");
  const info = db
    .prepare("UPDATE docs SET title = ?, data = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?")
    .run(text(body.title, 200) || "Нэргүй баримт", data, id(body.id), user.id);
  if (!info.changes) bad("Баримт олдсонгүй.", 404);
});

export const DELETE = route(({ user, body }) => {
  db.prepare("DELETE FROM docs WHERE id = ? AND user_id = ?").run(id(body.id), user.id);
});
