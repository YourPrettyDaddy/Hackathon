import { areFriends, db, notify, PUB } from "@/lib/db";
import { bad, id, route, text } from "@/lib/api";
import { demoResetAllowed } from "@/lib/demo-skills";

type ProjectRow = { id: number; user_id: number; title: string; description: string; link: string; tags: string; roles: string; created_at: string };
type PersonRow = { id: number; username: string; student_code: string | null; avatar: string; role: string; headline: string | null; chat_ready?: number };

const list = (s: string) => {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? (v as string[]) : [];
  } catch {
    return [];
  }
};
const project = (p: ProjectRow) => ({ ...p, tags: list(p.tags), roles: list(p.roles) });
/** Up to `max` short, distinct, non-empty strings from a client-sent array. */
const strings = (v: unknown, max: number, len: number) =>
  [...new Set((Array.isArray(v) ? v : []).map((t: unknown) => text(t, len)).filter(Boolean))].slice(0, max);

/** Friend, pending request either way, or nobody yet — decides the button on a person's card. */
function relation(me: number, other: number): "friend" | "pending" | "none" {
  if (areFriends(me, other)) return "friend";
  const pending = db
    .prepare("SELECT 1 FROM friendships WHERE status = 'pending' AND ((requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?))")
    .get(me, other, other, me);
  return pending ? "pending" : "none";
}

/**
 * Everything the «Ур чадвар» page shows: my profile, skills and projects (with join requests
 * for them), the community's most common skills, every other student with skills or projects,
 * and other students' projects that are looking for people. Filtering happens in the browser.
 */
export const GET = route(({ user }) => {
  const headline = (db.prepare("SELECT headline FROM skill_profiles WHERE user_id = ?").get(user.id) as { headline: string } | undefined)?.headline ?? "";
  const mySkills = db.prepare("SELECT id, name, level FROM skills WHERE user_id = ? ORDER BY level DESC, name").all(user.id);
  const requestsFor = db.prepare(
    `SELECT r.id, r.role, r.status, u.id AS person_id, u.username, u.student_code, u.avatar, u.role AS person_role
     FROM project_requests r JOIN users u ON u.id = r.user_id WHERE r.project_id = ? AND r.status <> 'declined' ORDER BY r.status = 'pending' DESC, r.id`
  );
  const myProjects = (db.prepare("SELECT * FROM projects WHERE user_id = ? ORDER BY id DESC").all(user.id) as ProjectRow[]).map((p) => ({
    ...project(p),
    requests: requestsFor.all(p.id),
  }));

  const top = db.prepare("SELECT name, COUNT(*) AS count FROM skills GROUP BY name COLLATE NOCASE ORDER BY count DESC, name LIMIT 14").all();

  const people = db
    .prepare(
      `SELECT ${PUB}, sp.headline, u.pubkey IS NOT NULL AS chat_ready FROM users u LEFT JOIN skill_profiles sp ON sp.user_id = u.id
       WHERE u.id <> ? AND (EXISTS (SELECT 1 FROM skills s WHERE s.user_id = u.id) OR EXISTS (SELECT 1 FROM projects p WHERE p.user_id = u.id))
       ORDER BY u.username LIMIT 200`
    )
    .all(user.id) as PersonRow[];
  const skillsOf = db.prepare("SELECT id, name, level FROM skills WHERE user_id = ? ORDER BY level DESC, name");
  const projectsOf = db.prepare("SELECT * FROM projects WHERE user_id = ? ORDER BY id DESC");

  const open = db
    .prepare(
      `SELECT ${PUB}, p.*, r.status AS my_request, r.role AS my_role FROM projects p JOIN users u ON u.id = p.user_id
       LEFT JOIN project_requests r ON r.project_id = p.id AND r.user_id = ?
       WHERE p.user_id <> ? AND p.roles <> '[]' ORDER BY p.id DESC LIMIT 30`
    )
    .all(user.id, user.id) as (ProjectRow & PersonRow & { my_request: string | null; my_role: string | null })[];

  return {
    me: { headline, skills: mySkills, projects: myProjects },
    top,
    people: people.map(({ chat_ready, ...p }) => ({
      ...p,
      headline: p.headline ?? "",
      chatReady: !!chat_ready, // has opened chat once, so has an encryption key
      skills: skillsOf.all(p.id),
      projects: (projectsOf.all(p.id) as ProjectRow[]).map(project),
      relation: relation(user.id, p.id),
    })),
    openProjects: open.map((p) => ({
      id: p.id, title: p.title, description: p.description, link: p.link, tags: list(p.tags), roles: list(p.roles),
      owner: { id: p.user_id, username: p.username, student_code: p.student_code, avatar: p.avatar, role: p.role },
      myRequest: p.my_request ? { status: p.my_request, role: p.my_role ?? "" } : null,
    })),
    demoReset: demoResetAllowed(),
  };
});

/**
 * action "headline": { headline }
 * action "skill":    add, or set the level of an existing one   { name, level: 1|2|3 }
 * action "project":  { title, description, link, tags[], roles[] }
 * action "join":     ask to join someone's project               { projectId, role }
 * action "answer":   owner accepts or declines a join request    { requestId, accept }
 */
export const POST = route(({ user, body }) => {
  if (body.action === "headline") {
    const headline = text(body.headline, 120);
    db.prepare("INSERT INTO skill_profiles (user_id, headline) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET headline = excluded.headline").run(user.id, headline);
    return { headline };
  }

  if (body.action === "skill") {
    const name = text(body.name, 40);
    const level = Number(body.level);
    if (!name) bad("Ур чадварын нэрийг оруулна уу.");
    if (![1, 2, 3].includes(level)) bad("Түвшнээ сонгоно уу.");
    const exists = db.prepare("SELECT 1 FROM skills WHERE user_id = ? AND name = ?").get(user.id, name);
    const count = (db.prepare("SELECT COUNT(*) AS n FROM skills WHERE user_id = ?").get(user.id) as { n: number }).n;
    if (!exists && count >= 30) bad("Хамгийн ихдээ 30 ур чадвар нэмнэ.");
    db.prepare("INSERT INTO skills (user_id, name, level) VALUES (?, ?, ?) ON CONFLICT(user_id, name) DO UPDATE SET level = excluded.level").run(user.id, name, level);
    return;
  }

  if (body.action === "project") {
    const title = text(body.title, 120);
    const link = text(body.link, 300);
    if (!title) bad("Төслийн нэрийг оруулна уу.");
    if (link && !/^https?:\/\/\S+$/i.test(link)) bad("Холбоос http:// эсвэл https://-ээр эхлэх ёстой.");
    const info = db
      .prepare("INSERT INTO projects (user_id, title, description, link, tags, roles) VALUES (?, ?, ?, ?, ?, ?)")
      .run(user.id, title, text(body.description, 600), link, JSON.stringify(strings(body.tags, 6, 30)), JSON.stringify(strings(body.roles, 6, 40)));
    return { id: Number(info.lastInsertRowid) };
  }

  if (body.action === "join") {
    const p = db.prepare("SELECT id, user_id, title, roles FROM projects WHERE id = ?").get(id(body.projectId)) as { id: number; user_id: number; title: string; roles: string } | undefined;
    if (!p) bad("Төсөл олдсонгүй.", 404);
    if (p.user_id === user.id) bad("Өөрийн төсөлдөө хүсэлт илгээх боломжгүй.");
    const roles = list(p.roles);
    const role = text(body.role, 40);
    if (roles.length && !roles.includes(role)) bad("Үүргээ сонгоно уу.");
    const prior = db.prepare("SELECT status FROM project_requests WHERE project_id = ? AND user_id = ?").get(p.id, user.id) as { status: string } | undefined;
    if (prior?.status === "pending") bad("Хүсэлт аль хэдийн илгээгдсэн байна.");
    if (prior?.status === "accepted") bad("Та энэ төслийн багт аль хэдийн орсон.");
    db.prepare(
      "INSERT INTO project_requests (project_id, user_id, role) VALUES (?, ?, ?) ON CONFLICT(project_id, user_id) DO UPDATE SET role = excluded.role, status = 'pending', created_at = datetime('now')"
    ).run(p.id, user.id, role);
    notify(p.user_id, `${user.username} «${p.title}» төсөлд тань${role ? ` «${role}» үүргээр` : ""} нэгдэх хүсэлт илгээлээ.`, "/skills");
    return;
  }

  if (body.action === "answer") {
    const r = db
      .prepare("SELECT r.id, r.user_id, r.role, p.title FROM project_requests r JOIN projects p ON p.id = r.project_id WHERE r.id = ? AND p.user_id = ? AND r.status = 'pending'")
      .get(id(body.requestId), user.id) as { id: number; user_id: number; role: string; title: string } | undefined;
    if (!r) bad("Хүсэлт олдсонгүй.", 404);
    db.prepare("UPDATE project_requests SET status = ? WHERE id = ?").run(body.accept ? "accepted" : "declined", r.id);
    notify(r.user_id, body.accept ? `${user.username} таныг «${r.title}» төслийн багт авлаа.` : `${user.username} «${r.title}» төслийн хүсэлтэд тань татгалзлаа.`, "/skills");
    return;
  }

  bad("Буруу хүсэлт.");
});

/** Remove one of your own skills or projects: { kind: "skill" | "project", id }. */
export const DELETE = route(({ user, body }) => {
  const table = body.kind === "project" ? "projects" : body.kind === "skill" ? "skills" : bad("Буруу хүсэлт.");
  db.prepare(`DELETE FROM ${table} WHERE id = ? AND user_id = ?`).run(id(body.id), user.id);
});
