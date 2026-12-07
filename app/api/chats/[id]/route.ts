import { areFriends, db } from "@/lib/db";
import { bad, id, route } from "@/lib/api";
import { setTyping, typingIn } from "@/lib/typing";

function member(chatId: number, userId: number) {
  const chat = db
    .prepare("SELECT c.id, c.is_group, c.created_by FROM chats c JOIN chat_members cm ON cm.chat_id = c.id WHERE c.id = ? AND cm.user_id = ?")
    .get(chatId, userId) as { id: number; is_group: number; created_by: number | null } | undefined;
  if (!chat) bad("Чат олдсонгүй.", 404);
  return chat;
}
const B64 = /^[A-Za-z0-9+/=]+$/;

/** Encrypted messages of a chat (ciphertext only). Marks them read. */
export const GET = route<{ id: string }>(({ user, params }) => {
  const chat = member(id(params.id), user.id);
  const { cleared_before } = db.prepare("SELECT cleared_before FROM chat_members WHERE chat_id = ? AND user_id = ?").get(chat.id, user.id) as { cleared_before: number };
  const messages = db
    .prepare("SELECT id, sender_id, iv, ct, created_at FROM (SELECT * FROM chat_messages WHERE chat_id = ? AND id > ? ORDER BY id DESC LIMIT 300) ORDER BY id")
    .all(chat.id, cleared_before) as { id: number }[];
  const last = messages.at(-1)?.id ?? 0;
  db.prepare("UPDATE chat_members SET last_read = MAX(last_read, ?) WHERE chat_id = ? AND user_id = ?").run(last, chat.id, user.id);
  return { messages, typing: typingIn(chat.id, user.id) };
});

export const POST = route<{ id: string }>(({ user, params, body }) => {
  const chat = member(id(params.id), user.id);
  const { iv, ct } = body;
  if (typeof iv !== "string" || typeof ct !== "string" || !B64.test(iv) || !B64.test(ct) || iv.length > 32 || ct.length > 12_000)
    bad("Мессеж буруу байна.");
  const info = db.prepare("INSERT INTO chat_messages (chat_id, sender_id, iv, ct) VALUES (?,?,?,?)").run(chat.id, user.id, iv, ct);
  setTyping(chat.id, user.id, false);
  db.prepare("UPDATE chats SET updated_at = datetime('now') WHERE id = ?").run(chat.id);
  return { id: Number(info.lastInsertRowid) };
});

/** Add a friend to a group. The caller wraps the chat key for the new member ("" if they have no key pair yet). */
export const PATCH = route<{ id: string }>(({ user, params, body }) => {
  const chat = member(id(params.id), user.id);
  if (!chat.is_group) bad("Хувийн чатад гишүүн нэмэх боломжгүй.");
  const uid = id(body.userId);
  if (!areFriends(user.id, uid)) bad("Зөвхөн найзаа нэмнэ.", 403);
  if (typeof body.encKey !== "string" || body.encKey.length > 600) bad("Чатын түлхүүр дутуу байна.");
  if (body.encKey === "" && (db.prepare("SELECT pubkey IS NOT NULL AS ok FROM users WHERE id = ?").get(uid) as { ok: number } | undefined)?.ok)
    bad("Чатын түлхүүр дутуу байна.");
  db.prepare("INSERT OR IGNORE INTO chat_members (chat_id, user_id, enc_key) VALUES (?,?,?)").run(chat.id, uid, body.encKey);
});

/**
 * Deliver the chat key to a member who was added before they had a key pair: { userId, encKey }.
 * Only a member who holds the key can call this, and only for a member whose copy is still pending.
 */
export const PUT = route<{ id: string }>(({ user, params, body }) => {
  const chat = member(id(params.id), user.id);
  const mine = db.prepare("SELECT enc_key FROM chat_members WHERE chat_id = ? AND user_id = ?").get(chat.id, user.id) as { enc_key: string };
  if (!mine.enc_key) bad("Танд энэ чатын түлхүүр алга.", 403);
  if (typeof body.encKey !== "string" || !body.encKey || body.encKey.length > 600) bad("Чатын түлхүүр дутуу байна.");
  const info = db
    .prepare("UPDATE chat_members SET enc_key = ? WHERE chat_id = ? AND user_id = ? AND enc_key = ''")
    .run(body.encKey, chat.id, id(body.userId));
  return { delivered: Number(info.changes) > 0 };
});

/**
 * Everything here affects only the caller — the other members keep their chat and history.
 * scope "history": clear the history for me.
 * scope "message": unsend one of my own messages.
 * scope "kick":    group admin (its creator) removes { userId } from the group.
 * scope "leave":   group → leave it (removed once empty; an admin hands admin to the longest-standing member);
 *                  direct chat → delete it from my list and clear
 *                  my history; it comes back if the other person writes again.
 */
export const DELETE = route<{ id: string }>(({ user, params, body }) => {
  const chat = member(id(params.id), user.id);
  if (body.scope === "message") {
    db.prepare("DELETE FROM chat_messages WHERE id = ? AND chat_id = ? AND sender_id = ?").run(id(body.messageId), chat.id, user.id);
  } else if (body.scope === "kick") {
    if (!chat.is_group) bad("Зөвхөн бүлгээс гишүүн хасна.");
    if (chat.created_by !== user.id) bad("Зөвхөн бүлгийн админ гишүүн хасна.", 403);
    const target = id(body.userId);
    if (target === user.id) bad("Өөрийгөө хасах бол «Бүлгээс гарах»-ыг ашиглана уу.");
    const info = db.prepare("DELETE FROM chat_members WHERE chat_id = ? AND user_id = ?").run(chat.id, target);
    if (!info.changes) bad("Энэ хүн бүлэгт алга.", 404);
    setTyping(chat.id, target, false);
  } else if (body.scope === "leave" && chat.is_group) {
    db.prepare("DELETE FROM chat_members WHERE chat_id = ? AND user_id = ?").run(chat.id, user.id);
    const next = db.prepare("SELECT user_id FROM chat_members WHERE chat_id = ? ORDER BY rowid LIMIT 1").get(chat.id) as { user_id: number } | undefined;
    if (!next) db.prepare("DELETE FROM chats WHERE id = ?").run(chat.id);
    else if (chat.created_by === user.id) db.prepare("UPDATE chats SET created_by = ? WHERE id = ?").run(next.user_id, chat.id);
  } else {
    const last = (db.prepare("SELECT COALESCE(MAX(id), 0) AS n FROM chat_messages WHERE chat_id = ?").get(chat.id) as { n: number }).n;
    db.prepare("UPDATE chat_members SET cleared_before = ?, last_read = MAX(last_read, ?), hidden = ? WHERE chat_id = ? AND user_id = ?")
      .run(last, last, body.scope === "leave" ? 1 : 0, chat.id, user.id);
    // Nobody can see these messages any more → drop them for real.
    const keep = (db.prepare("SELECT COALESCE(MIN(cleared_before), 0) AS n FROM chat_members WHERE chat_id = ?").get(chat.id) as { n: number }).n;
    db.prepare("DELETE FROM chat_messages WHERE chat_id = ? AND id <= ?").run(chat.id, keep);
  }
});
