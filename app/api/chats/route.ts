import { areFriends, db, PUB } from "@/lib/db";
import { bad, route, text } from "@/lib/api";
import { chatStreak } from "@/lib/streak";

/**
 * My copy of a chat key was wrapped by `by`. If that person has since left the chat (or was removed), the
 * client can't find their public key among the members — send it along, or the chat breaks with "missing key".
 */
const pubkeyOf = db.prepare("SELECT pubkey FROM users WHERE id = ?");
function wrapperKey(encKey: string, members: { id: number }[]): { id: number; pubkey: string } | null {
  if (!encKey) return null;
  try {
    const by = Number(JSON.parse(encKey).by);
    if (!by || members.some((m) => m.id === by)) return null;
    const pub = (pubkeyOf.get(by) as { pubkey: string | null } | undefined)?.pubkey;
    return pub ? { id: by, pubkey: pub } : null;
  } catch {
    return null;
  }
}

export const GET = route(({ user }) => {
  const chats = db
    .prepare(
      `SELECT c.id, c.is_group, c.name, c.created_by, cm.enc_key, cm.last_read,
              (SELECT MAX(id) FROM chat_messages m WHERE m.chat_id = c.id AND m.id > cm.cleared_before) AS last_id,
              (SELECT created_at FROM chat_messages m WHERE m.chat_id = c.id AND m.id > cm.cleared_before ORDER BY id DESC LIMIT 1) AS last_at,
              (SELECT COUNT(*) FROM chat_messages m WHERE m.chat_id = c.id AND m.id > MAX(cm.last_read, cm.cleared_before) AND m.sender_id <> @me) AS unread
       FROM chats c JOIN chat_members cm ON cm.chat_id = c.id AND cm.user_id = @me
       -- A chat I deleted stays out of my list until someone writes a new message in it.
       WHERE cm.hidden = 0 OR EXISTS (SELECT 1 FROM chat_messages m WHERE m.chat_id = c.id AND m.id > cm.cleared_before)
       ORDER BY COALESCE(last_id, 0) DESC, c.id DESC`
    )
    .all({ me: user.id }) as { id: number }[];
  // pending = this member has no copy of the chat key yet (they had no key pair when added).
  const members = db.prepare(`SELECT cm.chat_id, ${PUB}, u.pubkey, cm.enc_key = '' AS pending FROM chat_members cm JOIN users u ON u.id = cm.user_id WHERE cm.chat_id = ?`);
  return {
    me: user.id,
    chats: chats.map((c) => {
      const ms = members.all(c.id) as { id: number }[];
      const isGroup = (c as unknown as { is_group?: number }).is_group;
      return {
        ...c, members: ms, streak: isGroup ? null : chatStreak(c.id, ms.map((m) => m.id)),
        wrapper: wrapperKey((c as unknown as { enc_key: string }).enc_key, ms),
      };
    }),
  };
});

/**
 * Create a direct or group chat. The creator generates the chat key in the browser and sends it
 * already wrapped for every member (`keys[userId]`), so the server never holds a usable key.
 * A friend who has not created their key pair yet gets "" (pending); a member who holds the key
 * delivers it later (PUT /api/chats/:id) — so friends can start chatting right away.
 */
export const POST = route(({ user, body }) => {
  const others: number[] = Array.isArray(body.memberIds) ? [...new Set<number>(body.memberIds.map(Number))].filter((m) => m !== user.id) : [];
  if (!others.length) bad("Хамгийн багадаа нэг найз сонгоно уу.");
  if (others.length > 49) bad("Нэг бүлэгт 50 хүртэл гишүүн.");
  for (const o of others) if (!areFriends(user.id, o)) bad("Зөвхөн найзуудтайгаа чат үүсгэнэ.", 403);
  const isGroup = others.length > 1 || !!body.isGroup;
  const name = text(body.name, 60);
  if (isGroup && !name) bad("Бүлгийн нэр оруулна уу.");

  if (!isGroup) {
    const existing = db
      .prepare(
        `SELECT c.id FROM chats c WHERE c.is_group = 0
         AND EXISTS (SELECT 1 FROM chat_members WHERE chat_id = c.id AND user_id = ?)
         AND EXISTS (SELECT 1 FROM chat_members WHERE chat_id = c.id AND user_id = ?)`
      )
      .get(user.id, others[0]) as { id: number } | undefined;
    if (existing) {
      // Re-opening a direct chat I had deleted brings it back to my list (history stays cleared for me).
      db.prepare("UPDATE chat_members SET hidden = 0 WHERE chat_id = ? AND user_id = ?").run(existing.id, user.id);
      return { id: existing.id };
    }
  }
  const all = [user.id, ...others];
  const keys = body.keys as Record<string, unknown>;
  const hasPub = db.prepare("SELECT pubkey IS NOT NULL AS ok FROM users WHERE id = ?");
  for (const m of all) {
    const k = keys?.[m];
    if (typeof k !== "string" || k.length > 600) bad("Чатын түлхүүр дутуу байна.");
    // Only a member who really has no key pair may be left pending — never the creator.
    if (k === "" && (m === user.id || (hasPub.get(m) as { ok: number } | undefined)?.ok)) bad("Чатын түлхүүр дутуу байна.");
  }

  const create = db.transaction(() => {
    const info = db.prepare("INSERT INTO chats (is_group, name, created_by) VALUES (?,?,?)").run(isGroup ? 1 : 0, name, user.id);
    const ins = db.prepare("INSERT INTO chat_members (chat_id, user_id, enc_key) VALUES (?,?,?)");
    for (const m of all) ins.run(info.lastInsertRowid, m, keys[m] as string);
    return Number(info.lastInsertRowid);
  });
  return { id: create() };
});
