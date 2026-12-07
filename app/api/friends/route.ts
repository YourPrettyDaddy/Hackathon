import { db, notify, PUB } from "@/lib/db";
import { bad, id, route, text } from "@/lib/api";

export const GET = route(({ user }) => {
  const rows = db
    .prepare(
      `SELECT f.id AS friendship_id, f.status, f.requester_id, ${PUB}, u.pubkey, u.email, u.phone
       FROM friendships f JOIN users u ON u.id = CASE WHEN f.requester_id = @me THEN f.addressee_id ELSE f.requester_id END
       WHERE f.requester_id = @me OR f.addressee_id = @me ORDER BY u.username`
    )
    .all({ me: user.id }) as { status: string; requester_id: number; email?: string; phone?: string }[];
  // Contact details are for accepted friends only.
  for (const r of rows) if (r.status !== "accepted") { delete r.email; delete r.phone; }
  return {
    friends: rows.filter((r) => r.status === "accepted"),
    incoming: rows.filter((r) => r.status === "pending" && r.requester_id !== user.id),
    outgoing: rows.filter((r) => r.status === "pending" && r.requester_id === user.id),
  };
});

/** Send a friend request by student code (e.g. B26FA1315). */
export const POST = route(({ user, body }) => {
  const code = text(body.code, 20).toUpperCase();
  if (!code) bad("Оюутны кодыг оруулна уу.");
  const other = db.prepare("SELECT id, username FROM users WHERE student_code = ?").get(code) as { id: number; username: string } | undefined;
  if (!other) bad("Ийм кодтой хэрэглэгч бүртгэлгүй байна.", 404);
  if (other.id === user.id) bad("Өөртөө хүсэлт илгээх боломжгүй.");
  const existing = db
    .prepare("SELECT id, status, requester_id FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)")
    .get(user.id, other.id, other.id, user.id) as { id: number; status: string; requester_id: number } | undefined;
  if (existing?.status === "accepted") bad("Та хоёр аль хэдийн найзууд байна.");
  if (existing && existing.requester_id === user.id) bad("Хүсэлт аль хэдийн илгээгдсэн байна.");
  if (existing) {
    // They already asked us → accept instead of creating a mirror request.
    db.prepare("UPDATE friendships SET status = 'accepted' WHERE id = ?").run(existing.id);
    notify(other.id, `${user.username} таны найзын хүсэлтийг зөвшөөрлөө.`, "/messages");
    return { accepted: true, username: other.username };
  }
  db.prepare("INSERT INTO friendships (requester_id, addressee_id) VALUES (?, ?)").run(user.id, other.id);
  notify(other.id, `${user.username} танд найзын хүсэлт илгээлээ.`, "/messages");
  return { username: other.username };
});

/** Accept an incoming request. */
export const PATCH = route(({ user, body }) => {
  const f = db.prepare("SELECT requester_id FROM friendships WHERE id = ? AND addressee_id = ? AND status = 'pending'").get(id(body.id), user.id) as { requester_id: number } | undefined;
  if (!f) bad("Хүсэлт олдсонгүй.", 404);
  db.prepare("UPDATE friendships SET status = 'accepted' WHERE id = ?").run(body.id);
  notify(f.requester_id, `${user.username} таны найзын хүсэлтийг зөвшөөрлөө.`, "/messages");
});

/** Decline a request or remove a friend. */
export const DELETE = route(({ user, body }) => {
  db.prepare("DELETE FROM friendships WHERE id = ? AND (requester_id = ? OR addressee_id = ?)").run(id(body.id), user.id, user.id);
});
