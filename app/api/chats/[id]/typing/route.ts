import { db } from "@/lib/db";
import { bad, id, route } from "@/lib/api";
import { setTyping } from "@/lib/typing";

/** { typing: boolean } — the composer pings this while the user types. */
export const POST = route<{ id: string }>(({ user, params, body }) => {
  const chatId = id(params.id);
  if (!db.prepare("SELECT 1 FROM chat_members WHERE chat_id = ? AND user_id = ?").get(chatId, user.id)) bad("Чат олдсонгүй.", 404);
  setTyping(chatId, user.id, body.typing !== false);
});
