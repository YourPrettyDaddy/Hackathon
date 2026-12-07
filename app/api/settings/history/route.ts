import { db } from "@/lib/db";
import { getCurrentUser, jsonError } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return jsonError("Нэвтрэх шаардлагатай.", 401);
  const row = db
    .prepare(
      `SELECT COUNT(DISTINCT c.id) AS conversations, COUNT(m.id) AS messages
       FROM conversations c LEFT JOIN messages m ON m.conversation_id = c.id
       WHERE c.user_id = ?`
    )
    .get(user.id);
  return Response.json(row);
}

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return jsonError("Нэвтрэх шаардлагатай.", 401);
  const info = db.prepare("DELETE FROM conversations WHERE user_id = ?").run(user.id);
  return Response.json({ ok: true, deleted: info.changes });
}
