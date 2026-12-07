import { db } from "@/lib/db";
import { route } from "@/lib/api";

export const GET = route(({ user }) => ({
  notifications: db.prepare("SELECT id, text, link, read, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30").all(user.id),
  unread: (db.prepare("SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read = 0").get(user.id) as { n: number }).n,
  unreadChats: (db
    .prepare(
      `SELECT COUNT(*) AS n FROM chat_messages m JOIN chat_members cm ON cm.chat_id = m.chat_id AND cm.user_id = ?
       WHERE m.id > cm.last_read AND m.sender_id <> cm.user_id`
    )
    .get(user.id) as { n: number }).n,
}));

/** Mark everything read. */
export const POST = route(({ user }) => {
  db.prepare("UPDATE notifications SET read = 1 WHERE user_id = ?").run(user.id);
});
