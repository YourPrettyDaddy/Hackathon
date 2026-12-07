import "@/lib/post-extras";
import { db, notify } from "@/lib/db";
import { bad, id, route, text } from "@/lib/api";

const TYPES = ["like", "love", "laugh", "wow", "sad", "idea"];

function visiblePost(postId: number, userId: number) {
  const p = db
    .prepare(
      `SELECT p.id, p.user_id FROM posts p LEFT JOIN cohorts c ON c.id = p.cohort_id
       WHERE p.id = ? AND (p.cohort_id IS NULL OR c.teacher_id = ? OR p.cohort_id IN (SELECT cohort_id FROM cohort_members WHERE user_id = ?))`
    )
    .get(postId, userId, userId) as { id: number; user_id: number } | undefined;
  if (!p) bad("Нийтлэл олдсонгүй.", 404);
  return p;
}

/**
 * React (body.reaction, null to remove), react to a comment (body.commentId + body.commentReaction, null to remove),
 * save for later (body.save) or comment (body.comment).
 */
export const POST = route<{ id: string }>(({ user, params, body }) => {
  const post = visiblePost(id(params.id), user.id);
  if ("vote" in body) {
    const p = db.prepare("SELECT options FROM polls WHERE post_id = ?").get(post.id) as { options: string } | undefined;
    if (!p) bad("Энэ нийтлэлд санал асуулга алга.", 404);
    if (body.vote === null) db.prepare("DELETE FROM poll_votes WHERE post_id = ? AND user_id = ?").run(post.id, user.id);
    else {
      const n = (JSON.parse(p.options) as string[]).length;
      if (!Number.isInteger(body.vote) || body.vote < 0 || body.vote >= n) bad("Буруу сонголт.");
      db.prepare("INSERT INTO poll_votes (post_id, user_id, option) VALUES (?,?,?) ON CONFLICT (post_id, user_id) DO UPDATE SET option = excluded.option, voted_at = datetime('now')")
        .run(post.id, user.id, body.vote);
    }
    return;
  }
  if ("reaction" in body) {
    if (body.reaction === null) db.prepare("DELETE FROM post_reactions WHERE post_id = ? AND user_id = ?").run(post.id, user.id);
    else {
      if (!TYPES.includes(body.reaction)) bad("Буруу реакц.");
      db.prepare("INSERT INTO post_reactions (post_id, user_id, type) VALUES (?,?,?) ON CONFLICT (post_id, user_id) DO UPDATE SET type = excluded.type").run(post.id, user.id, body.reaction);
    }
    return;
  }
  if ("commentReaction" in body) {
    const c = db.prepare("SELECT id, user_id FROM post_comments WHERE id = ? AND post_id = ?").get(id(body.commentId), post.id) as
      | { id: number; user_id: number }
      | undefined;
    if (!c) bad("Сэтгэгдэл олдсонгүй.", 404);
    if (body.commentReaction === null) db.prepare("DELETE FROM comment_reactions WHERE comment_id = ? AND user_id = ?").run(c.id, user.id);
    else {
      if (!TYPES.includes(body.commentReaction)) bad("Буруу реакц.");
      const had = db.prepare("SELECT 1 FROM comment_reactions WHERE comment_id = ? AND user_id = ?").get(c.id, user.id);
      db.prepare("INSERT INTO comment_reactions (comment_id, user_id, type) VALUES (?,?,?) ON CONFLICT (comment_id, user_id) DO UPDATE SET type = excluded.type").run(c.id, user.id, body.commentReaction);
      if (!had && c.user_id !== user.id) notify(c.user_id, `${user.username} таны сэтгэгдэлд реакц үлдээлээ.`, "/feed");
    }
    return;
  }
  if ("save" in body) {
    if (body.save) db.prepare("INSERT OR IGNORE INTO post_saves (post_id, user_id) VALUES (?, ?)").run(post.id, user.id);
    else db.prepare("DELETE FROM post_saves WHERE post_id = ? AND user_id = ?").run(post.id, user.id);
    return;
  }
  const comment = text(body.comment, 1000);
  if (!comment) bad("Сэтгэгдлээ бичнэ үү.");
  // body.replyTo = the comment being answered (a top-level one or a reply in its thread).
  let parentId: number | null = null;
  let answered: number | null = null;
  if (body.replyTo != null) {
    const rc = db.prepare("SELECT id, user_id, parent_id FROM post_comments WHERE id = ? AND post_id = ?").get(id(body.replyTo), post.id) as
      | { id: number; user_id: number; parent_id: number | null }
      | undefined;
    if (!rc) bad("Хариулах сэтгэгдэл олдсонгүй.", 404);
    parentId = rc.parent_id ?? rc.id;
    answered = rc.user_id;
  }
  db.prepare("INSERT INTO post_comments (post_id, user_id, content, parent_id) VALUES (?,?,?,?)").run(post.id, user.id, comment, parentId);
  if (answered && answered !== user.id) notify(answered, `${user.username} таны сэтгэгдэлд хариулав: ${comment.slice(0, 80)}`, "/feed");
  if (post.user_id !== user.id && post.user_id !== answered)
    notify(post.user_id, `${user.username} таны нийтлэлд сэтгэгдэл бичлээ: ${comment.slice(0, 80)}`, "/feed");
});

export const DELETE = route<{ id: string }>(({ user, params }) => {
  const info = db.prepare("DELETE FROM posts WHERE id = ? AND user_id = ?").run(id(params.id), user.id);
  if (!info.changes) bad("Зөвхөн өөрийн нийтлэлийг устгана.", 403);
});
