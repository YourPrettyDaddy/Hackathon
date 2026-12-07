import { areFriends, db } from "@/lib/db";
import { bad, id, route } from "@/lib/api";

function member(chatId: number, userId: number) {
  const chat = db
    .prepare("SELECT c.id, c.is_group FROM chats c JOIN chat_members cm ON cm.chat_id = c.id WHERE c.id = ? AND cm.user_id = ?")
    .get(chatId, userId) as { id: number; is_group: number } | undefined;
  if (!chat) bad("Чат олдсонгүй.", 404);
  return chat;
}
const B64 = /^[A-Za-z0-9+/=]+$/;

/** Encrypted messages of a chat (ciphertext only). Marks them read. */
export const GET = route<{ id: string }>(({ user, params }) => {
  const chat = member(id(params.id), user.id);
  const messages = db
    .prepare("SELECT id, sender_id, iv, ct, created_at FROM (SELECT * FROM chat_messages WHERE chat_id = ? ORDER BY id DESC LIMIT 300) ORDER BY id")
    .all(chat.id) as { id: number }[];
  const last = messages.at(-1)?.id ?? 0;
  db.prepare("UPDATE chat_members SET last_read = MAX(last_read, ?) WHERE chat_id = ? AND user_id = ?").run(last, chat.id, user.id);
  return { messages };
});

export const POST = route<{ id: string }>(({ user, params, body }) => {
  const chat = member(id(params.id), user.id);
  const { iv, ct } = body;
  if (typeof iv !== "string" || typeof ct !== "string" || !B64.test(iv) || !B64.test(ct) || iv.length > 32 || ct.length > 12_000)
    bad("Мессеж буруу байна.");
  const info = db.prepare("INSERT INTO chat_messages (chat_id, sender_id, iv, ct) VALUES (?,?,?,?)").run(chat.id, user.id, iv, ct);
  db.prepare("UPDATE chats SET updated_at = datetime('now') WHERE id = ?").run(chat.id);
  return { id: Number(info.lastInsertRowid) };
});

/** Add a friend to a group. The caller wraps the chat key for the new member. */
export const PATCH = route<{ id: string }>(({ user, params, body }) => {
  const chat = member(id(params.id), user.id);
  if (!chat.is_group) bad("Хувийн чатад гишүүн нэмэх боломжгүй.");
  const uid = id(body.userId);
  if (!areFriends(user.id, uid)) bad("Зөвхөн найзаа нэмнэ.", 403);
  if (typeof body.encKey !== "string" || body.encKey.length > 600) bad("Чатын түлхүүр дутуу байна.");
  db.prepare("INSERT OR IGNORE INTO chat_members (chat_id, user_id, enc_key) VALUES (?,?,?)").run(chat.id, uid, body.encKey);
});

/**
 * scope "history": wipe every message of the chat for all members.
 * scope "message": delete one of your own messages.
 * scope "leave":   leave the chat (it is removed once empty, or immediately for a direct chat).
 */
export const DELETE = route<{ id: string }>(({ user, params, body }) => {
  const chat = member(id(params.id), user.id);
  if (body.scope === "message") {
    db.prepare("DELETE FROM chat_messages WHERE id = ? AND chat_id = ? AND sender_id = ?").run(id(body.messageId), chat.id, user.id);
  } else if (body.scope === "leave") {
    db.prepare("DELETE FROM chat_members WHERE chat_id = ? AND user_id = ?").run(chat.id, user.id);
    const left = (db.prepare("SELECT COUNT(*) AS n FROM chat_members WHERE chat_id = ?").get(chat.id) as { n: number }).n;
    if (!chat.is_group || left === 0) db.prepare("DELETE FROM chats WHERE id = ?").run(chat.id);
  } else {
    db.prepare("DELETE FROM chat_messages WHERE chat_id = ?").run(chat.id);
  }
});
