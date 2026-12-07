import { areFriends, db, PUB } from "@/lib/db";
import { route } from "@/lib/api";
import { listDocs } from "@/lib/knowledge";

/** Top-bar search: people by name or student code, and handbook documents by title. */
export const GET = route(({ user, req }) => {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2) return { users: [], docs: [] };
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const users = db
    .prepare(`SELECT ${PUB} FROM users u WHERE u.id <> ? AND (u.username LIKE ? ESCAPE '\\' OR u.student_code LIKE ? ESCAPE '\\') ORDER BY u.username LIMIT 6`)
    .all(user.id, like, like) as { id: number }[];
  const term = q.toLowerCase();
  const docs = listDocs()
    .filter((d) => d.title.toLowerCase().includes(term) || d.summary.toLowerCase().includes(term))
    .slice(0, 4)
    .map(({ slug, title }) => ({ slug, title }));
  return { users: users.map((u) => ({ ...u, friend: areFriends(user.id, u.id) })), docs };
});
