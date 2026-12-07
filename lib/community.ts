import "server-only";
import { bad, text } from "./api";
import { addColumnTo, db, PUB, type User } from "./db";

/**
 * Community: тэнхим (departments). Enter a department and post; its posts also show in the main news feed.
 * Who may post is set per department:
 *   "open"     — everyone;
 *   "approved" — teachers, and students a teacher has approved (students ask first).
 */
db.exec(`
  CREATE TABLE IF NOT EXISTS departments (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    short       TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    hue         INTEGER NOT NULL DEFAULT 222,
    created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS department_posters (
    department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
    user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved')),
    created_at    TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (department_id, user_id)
  );
`);
const cols = (table: string) => (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
// addColumnTo tolerates another process (next build workers) adding the same column at the same time.
addColumnTo(db, "departments", "post_mode", "TEXT NOT NULL DEFAULT 'open' CHECK (post_mode IN ('open', 'approved'))");
// Posts made in a department carry it, so the feed can say where they came from.
if (addColumnTo(db, "posts", "department_id", "INTEGER REFERENCES departments(id) ON DELETE CASCADE")) {
  // An earlier build posted into majors inside a department: move those posts up to the department.
  if (cols("posts").includes("major_id") && db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'majors'").get())
    db.exec("UPDATE posts SET department_id = (SELECT department_id FROM majors WHERE majors.id = posts.major_id) WHERE major_id IS NOT NULL");
}

export type PostMode = "open" | "approved";
/** What the user may do in a department: post, wait for approval, or ask. */
export type Access = "post" | "pending" | "ask";

type DeptRow = { id: number; name: string; short: string; description: string; hue: number; post_mode: PostMode; created_by: number | null };

export function access(user: User, dept: { id: number; post_mode: PostMode }): Access {
  if (dept.post_mode === "open" || user.role === "teacher") return "post";
  const r = db.prepare("SELECT status FROM department_posters WHERE department_id = ? AND user_id = ?").get(dept.id, user.id) as { status: string } | undefined;
  return r?.status === "approved" ? "post" : r ? "pending" : "ask";
}

export function departmentRow(id: number) {
  const d = db.prepare("SELECT id, name, short, description, hue, post_mode, created_by FROM departments WHERE id = ?").get(id) as DeptRow | undefined;
  if (!d) bad("Тэнхим олдсонгүй.", 404);
  return d;
}

/** All departments with their numbers. */
export function overview() {
  return db
    .prepare(
      `SELECT d.id, d.name, d.short, d.description, d.hue, d.post_mode, d.created_by,
         (SELECT COUNT(*) FROM posts p WHERE p.department_id = d.id) AS posts,
         (SELECT COUNT(DISTINCT p.user_id) FROM posts p WHERE p.department_id = d.id) AS authors,
         (SELECT MAX(p.created_at) FROM posts p WHERE p.department_id = d.id) AS last_post
       FROM departments d ORDER BY d.name`,
    )
    .all();
}

/** One department, the user's access, and (for teachers) who asked for or has posting rights. */
export function department(id: number, user: User) {
  const d = departmentRow(id);
  const posters =
    user.role === "teacher"
      ? db.prepare(`SELECT ${PUB}, dp.status FROM department_posters dp JOIN users u ON u.id = dp.user_id WHERE dp.department_id = ? ORDER BY dp.status DESC, dp.created_at`).all(d.id)
      : [];
  return { department: { ...d, canEdit: d.created_by === user.id, access: access(user, d) }, posters };
}

export function departmentFields(body: Record<string, any>) {
  const name = text(body.name, 80);
  if (!name) bad("Тэнхимийн нэрээ бичнэ үү.");
  const hue = Math.round(Number(body.hue));
  return {
    name,
    short: text(body.short, 12),
    description: text(body.description, 400),
    hue: Number.isFinite(hue) ? ((hue % 360) + 360) % 360 : 222,
    post_mode: (body.post_mode === "approved" ? "approved" : "open") as PostMode,
  };
}
