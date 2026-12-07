import { db, notify, PUB } from "@/lib/db";
import { bad, image, route, text } from "@/lib/api";
import { access, departmentRow } from "@/lib/community";
import { extrasFor } from "@/lib/post-extras";

type PostRow = {
  id: number; user_id: number; cohort_id: number | null; cohort_name: string | null; content: string; image: string; mentions: string; created_at: string;
  department_id: number | null; dept_name: string | null; dept_short: string | null;
};

/**
 * Campus-wide posts (including those made in departments) plus posts of the user's classes.
 * `?department=<id>` gives one department's posts.
 */
export const GET = route(({ user, req }) => {
  const q = new URL(req.url).searchParams;
  const dept = Number(q.get("department")) || 0;
  const where = dept
    ? "p.department_id = @dept"
    : `p.cohort_id IS NULL
          OR c.teacher_id = @me
          OR p.cohort_id IN (SELECT cohort_id FROM cohort_members WHERE user_id = @me)`;
  const posts = db
    .prepare(
      `SELECT p.*, c.name AS cohort_name, d.name AS dept_name, d.short AS dept_short,
              ${PUB.replace(/u\.id/, "u.id AS author_id")}
       FROM posts p JOIN users u ON u.id = p.user_id LEFT JOIN cohorts c ON c.id = p.cohort_id LEFT JOIN departments d ON d.id = p.department_id
       WHERE ${where}
       ORDER BY p.id DESC LIMIT 60`
    )
    .all(dept ? { dept } : { me: user.id }) as (PostRow & Record<string, unknown>)[];
  if (!posts.length) return { posts: [] };

  const ids = posts.map((p) => p.id).join(","); // integers from our own query
  const reactions = db.prepare(`SELECT post_id, user_id, type FROM post_reactions WHERE post_id IN (${ids})`).all() as { post_id: number; user_id: number; type: string }[];
  const comments = db
    .prepare(`SELECT pc.id, pc.post_id, pc.parent_id, pc.content, pc.created_at, ${PUB.replace(/u\.id/, "u.id AS user_id")} FROM post_comments pc JOIN users u ON u.id = pc.user_id WHERE pc.post_id IN (${ids}) ORDER BY pc.id`)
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

  const extras = extrasFor(posts.map((p) => p.id), user.id);

  return {
    posts: posts.map((p) => {
      const rs = reactions.filter((r) => r.post_id === p.id);
      const counts: Record<string, number> = {};
      for (const r of rs) counts[r.type] = (counts[r.type] || 0) + 1;
      return {
        id: p.id, content: p.content, image: p.image, created_at: p.created_at,
        cohort: p.cohort_id ? { id: p.cohort_id, name: p.cohort_name } : null,
        department: p.department_id ? { id: p.department_id, name: p.dept_name, short: p.dept_short } : null,
        mentions: (JSON.parse(p.mentions) as number[]).map((id) => ({ id, username: names.get(id) ?? "?" })),
        author: { id: p.author_id, username: p.username, student_code: p.student_code, avatar: p.avatar, role: p.role },
        reactions: counts,
        myReaction: rs.find((r) => r.user_id === user.id)?.type ?? null,
        comments: comments.filter((c) => c.post_id === p.id).map((c) => withReactions(c as unknown as { id: number })),
        mine: p.user_id === user.id,
        saved: saved.has(p.id),
        poll: extras.polls.get(p.id) ?? null,
        file: extras.files.get(p.id) ?? null,
      };
    }),
  };
});

/** Poll options from the composer: 2–6 distinct, non-empty, up to 100 characters each. */
function pollOptions(v: unknown): string[] | null {
  if (v == null) return null;
  if (!Array.isArray(v)) bad("Санал асуулга буруу байна.");
  const opts = (v as unknown[]).map((o) => text(o, 100)).filter(Boolean);
  if (opts.length < 2) bad("Санал асуулгад хамгийн багадаа 2 сонголт оруулна уу.");
  if (opts.length > 6) bad("Санал асуулгад 6 хүртэл сонголт.");
  if (new Set(opts.map((o) => o.toLowerCase())).size !== opts.length) bad("Сонголтууд давхардсан байна.");
  return opts;
}

export const POST = route(({ user, body }) => {
  const content = text(body.content, 3000);
  const img = image(body.image);
  const poll = pollOptions(body.poll);
  const fileId = body.fileId == null ? null : Number(body.fileId);
  if (fileId !== null) {
    const f = db.prepare("SELECT id FROM uploads WHERE id = ? AND user_id = ? AND id NOT IN (SELECT file_id FROM posts WHERE file_id IS NOT NULL)").get(fileId, user.id);
    if (!f) bad("Хавсаргасан файл олдсонгүй. Дахин сонгоно уу.");
  }
  if (poll && !content) bad("Санал асуулгын асуултаа бичнэ үү.");
  if (!content && !img && fileId === null) bad("Нийтлэлээ бичнэ үү.");
  // Poll + file are attached after the post row exists (both branches below).
  const attach = (postId: number) => {
    if (fileId !== null) db.prepare("UPDATE posts SET file_id = ? WHERE id = ?").run(fileId, postId);
    if (poll) db.prepare("INSERT INTO polls (post_id, options) VALUES (?, ?)").run(postId, JSON.stringify(poll));
    return { id: postId };
  };

  // A post in a department: allowed by its posting rule, shown in the main feed too.
  if (body.departmentId) {
    const dept = departmentRow(Number(body.departmentId));
    if (access(user, dept) !== "post") bad("Энэ тэнхимд зөвхөн багш болон зөвшөөрөгдсөн хүмүүс пост оруулна.", 403);
    const info = db.prepare("INSERT INTO posts (user_id, department_id, content, image, mentions) VALUES (?,?,?,?,'[]')").run(user.id, dept.id, content, img);
    return attach(Number(info.lastInsertRowid));
  }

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
  return attach(Number(info.lastInsertRowid));
});
