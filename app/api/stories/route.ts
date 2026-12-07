import { db, PUB } from "@/lib/db";
import { bad, image, route, text } from "@/lib/api";
import { LIVE, purgeStories, STORY_BGS } from "@/lib/stories";

type Row = { id: number; user_id: number; image: string; text: string; bg: string; created_at: string; seen: number };

/** Live stories grouped by person: mine first, then people with unseen stories, newest first. */
export const GET = route(({ user }) => {
  const rows = db
    .prepare(
      `SELECT s.id, s.user_id, s.image, s.text, s.bg, s.created_at,
              EXISTS (SELECT 1 FROM story_views v WHERE v.story_id = s.id AND v.user_id = @me) AS seen
       FROM stories s WHERE ${LIVE} ORDER BY s.id`
    )
    .all({ me: user.id }) as Row[];
  const ids = [...new Set(rows.map((r) => r.user_id))];
  if (!ids.length) return { groups: [] };
  const users = new Map(
    (db.prepare(`SELECT ${PUB} FROM users u WHERE u.id IN (${ids.join(",")})`).all() as { id: number }[]).map((u) => [u.id, u])
  );
  const groups = ids.map((uid) => {
    const stories = rows.filter((r) => r.user_id === uid).map((r) => ({ ...r, seen: !!r.seen || uid === user.id }));
    return { user: users.get(uid), stories, allSeen: stories.every((s) => s.seen), latest: stories.at(-1)!.id };
  });
  groups.sort((a, b) => {
    const mine = Number(b.user?.id === user.id) - Number(a.user?.id === user.id);
    return mine || Number(a.allSeen) - Number(b.allSeen) || b.latest - a.latest;
  });
  return { groups };
});

/** New story: { image } (data URL) or { text, bg }. At most 10 live stories per person. */
export const POST = route(({ user, body }) => {
  const img = body.image ? image(body.image, 600_000) : "";
  const caption = text(body.text, 300);
  if (!img && !caption) bad("Зураг эсвэл текст нэмнэ үү.");
  const bg = STORY_BGS.includes(body.bg) ? body.bg : STORY_BGS[0];
  const live = (db.prepare(`SELECT COUNT(*) AS n FROM stories s WHERE s.user_id = ? AND ${LIVE}`).get(user.id) as { n: number }).n;
  if (live >= 10) bad("Нэг дор хамгийн ихдээ 10 story байна. Хуучнаасаа устгаад дахин оролдоно уу.");
  purgeStories();
  const info = db.prepare("INSERT INTO stories (user_id, image, text, bg) VALUES (?,?,?,?)").run(user.id, img, caption, bg);
  return { id: Number(info.lastInsertRowid) };
});
