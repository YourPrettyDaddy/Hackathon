import { db, PUB } from "@/lib/db";
import { bad, id, route } from "@/lib/api";
import { LIVE } from "@/lib/stories";

function live(storyId: number) {
  const s = db.prepare(`SELECT s.id, s.user_id FROM stories s WHERE s.id = ? AND ${LIVE}`).get(storyId) as { id: number; user_id: number } | undefined;
  if (!s) bad("Story олдсонгүй эсвэл хугацаа нь дууссан.", 404);
  return s;
}

/** Who viewed my story (owner only). */
export const GET = route<{ id: string }>(({ user, params }) => {
  const s = live(id(params.id));
  if (s.user_id !== user.id) bad("Зөвхөн өөрийн story-г үзсэн хүмүүсийг харна.", 403);
  const viewers = db
    .prepare(`SELECT ${PUB}, v.viewed_at FROM story_views v JOIN users u ON u.id = v.user_id WHERE v.story_id = ? ORDER BY v.viewed_at DESC`)
    .all(s.id);
  return { viewers };
});

/** Mark as seen. */
export const POST = route<{ id: string }>(({ user, params }) => {
  const s = live(id(params.id));
  if (s.user_id !== user.id) db.prepare("INSERT OR IGNORE INTO story_views (story_id, user_id) VALUES (?, ?)").run(s.id, user.id);
});

export const DELETE = route<{ id: string }>(({ user, params }) => {
  const info = db.prepare("DELETE FROM stories WHERE id = ? AND user_id = ?").run(id(params.id), user.id);
  if (!info.changes) bad("Зөвхөн өөрийн story-г устгана.", 403);
});
