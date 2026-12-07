import { db, latestConversation, conversationMessages } from "@/lib/db";
import { getCurrentUser, jsonError } from "@/lib/auth";

/** Start a fresh thread. Old threads stay in history until deleted in Settings. */
export async function POST() {
  const user = await getCurrentUser();
  if (!user) return jsonError("Нэвтрэх шаардлагатай.", 401);
  const current = latestConversation(user.id);
  // Don't stack up empty threads.
  if (current && conversationMessages(current.id).length === 0) return Response.json({ ok: true, id: current.id });
  const info = db.prepare("INSERT INTO conversations (user_id) VALUES (?)").run(user.id);
  return Response.json({ ok: true, id: Number(info.lastInsertRowid) });
}
