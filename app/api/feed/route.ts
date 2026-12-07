import { db, notify, PUB } from "@/lib/db";
import { bad, image, route, text } from "@/lib/api";

type PostRow = { id: number; user_id: number; cohort_id: number | null; cohort_name: string | null; content: string; image: string; mentions: string; created_at: string };

export const GET = route(({ user }) => {
  // Campus-wide posts plus posts of the classes this user teaches or belongs to.
  const posts = db
    .prepare(
      `SELECT p.*, c.name AS cohort_name, ${PUB.replace(/u\.id/, "u.id AS author_id")}
       FROM posts p JOIN users u ON u.id = p.user_id LEFT JOIN cohorts c ON c.id = p.cohort_id
       WHERE p.cohort_id IS NULL
          OR c.teacher_id = @me
          OR p.cohort_id IN (SELECT cohort_id FROM cohort_members WHERE user_id = @me)
       ORDER BY p.id DESC LIMIT 60`
    )
    .all({ me: user.id }) as (PostRow & Record<string, unknown>)[];
  if (!posts.length) return { posts: [] };

  const ids = posts.map((p) => p.id).join(","); // integers from our own query
  const reactions = db.prepare(`SELECT post_id, user_id, type FROM post_reactions WHERE post_id IN (${ids})`).all() as { post_id: number; user_id: number; type: string }[];
  const comments = db
    .prepare(`SELECT pc.id, pc.post_id, pc.content, pc.created_at, ${PUB.replace(/u\.id/, "u.id AS user_id")} FROM post_comments pc JOIN users u ON u.id = pc.user_id WHERE pc.post_id IN (${ids}) ORDER BY pc.id`)
    .all() as { post_id: number }[];
  const cIds = (comments as unknown as { id: number }[]).map((c) => c.id).join(",");
  const creacts = cIds
    ? (db.prepare(`SELECT comment_id, user_id, type FROM comment_reactions WHERE comment_id IN (${cIds})`).all() as { comment_id: number; user_id: number; type: string }[])
    : [];
  const withReactions = (c: { id: number }) => {
    const rs = creacts.filter((r) => r.comment_id === c.id);
    const counts: Record<string, number> = {};
    for (const r of rs) counts[r.type] = (counts[r.type] || 0) + 1;
    return { ...c, reactions: counts, myReaction: rs.find((r) => r.user_id === user.id)?.type ?? null };
  };
  const saved = new Set((db.prepare(`SELECT post_id FROM post_saves WHERE user_id = ? AND post_id IN (${ids})`).all(user.id) as { post_id: number }[]).map((r) => r.post_id));
  const mentionIds = [...new Set(posts.flatMap((p) => JSON.parse(p.mentions) as number[]))];
  const names = new Map<number, string>();
  if (mentionIds.length)
    for (const r of db.prepare(`SELECT id, username FROM users WHERE id IN (${mentionIds.map(Number).join(",")})`).all() as { id: number; username: string }[])
      names.set(r.id, r.username);

  return {
    posts: posts.map((p) => {
      const rs = reactions.filter((r) => r.post_id === p.id);
      const counts: Record<string, number> = {};
      for (const r of rs) counts[r.type] = (counts[r.type] || 0) + 1;
      return {
        id: p.id, content: p.content, image: p.image, created_at: p.created_at,
        cohort: p.cohort_id ? { id: p.cohort_id, name: p.cohort_name } : null,
        mentions: (JSON.parse(p.mentions) as number[]).map((id) => ({ id, username: names.get(id) ?? "?" })),
        author: { id: p.author_id, username: p.username, student_code: p.student_code, avatar: p.avatar, role: p.role },
        reactions: counts,
        myReaction: rs.find((r) => r.user_id === user.id)?.type ?? null,
        comments: comments.filter((c) => c.post_id === p.id).map((c) => withReactions(c as unknown as { id: number })),
        mine: p.user_id === user.id,
        saved: saved.has(p.id),
      };
    }),
  };
});

export const POST = route(({ user, body }) => {
  const content = text(body.content, 3000);
  const img = image(body.image);
  if (!content && !img) bad("Нийтлэлээ бичнэ үү.");

  let cohortId: number | null = null;
  let mentions: number[] = [];
  if (body.cohortId) {
    const cohort = db.prepare("SELECT id, name FROM cohorts WHERE id = ? AND teacher_id = ?").get(Number(body.cohortId), user.id) as { id: number; name: string } | undefined;
    if (!cohort) bad("Зөвхөн өөрийн ангид зарлал нийтэлнэ.", 403);
    cohortId = cohort.id;
    const members = new Set((db.prepare("SELECT user_id FROM cohort_members WHERE cohort_id = ?").all(cohortId) as { user_id: number }[]).map((m) => m.user_id));
    mentions = Array.isArray(body.mentions) ? [...new Set(body.mentions.map(Number))].filter((m) => members.has(m)) : [];
    const short = content.slice(0, 80);
    for (const m of members)
      notify(m, mentions.includes(m) ? `${user.username} таныг «${cohort.name}» ангийн зарлалд дурдлаа: ${short}` : `${user.username} «${cohort.name}» ангид зарлал нийтэллээ: ${short}`, "/feed");
  }
  const info = db.prepare("INSERT INTO posts (user_id, cohort_id, content, image, mentions) VALUES (?,?,?,?,?)").run(user.id, cohortId, content, img, JSON.stringify(mentions));
  return { id: Number(info.lastInsertRowid) };
});
