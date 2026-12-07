import { db } from "@/lib/db";
import { bad, id, route, text } from "@/lib/api";

const TEMPLATES = ["biye-daalt", "dadlaga", "blank"];

export const GET = route(({ user, req }) => {
  const docId = new URL(req.url).searchParams.get("id");
  if (docId) {
    const doc = db.prepare("SELECT id, template, title, data, updated_at FROM docs WHERE id = ? AND user_id = ?").get(id(docId), user.id);
    if (!doc) bad("Баримт олдсонгүй.", 404);
    return { doc };
  }
  return { docs: db.prepare("SELECT id, template, title, updated_at FROM docs WHERE user_id = ? ORDER BY updated_at DESC").all(user.id) };
});

export const POST = route(({ user, body }) => {
  if (!TEMPLATES.includes(body.template)) bad("Загвар буруу байна.");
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
