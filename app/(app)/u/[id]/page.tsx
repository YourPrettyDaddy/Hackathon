import { notFound } from "next/navigation";
import { Mail, Phone } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import "@/lib/community"; // ensures posts.department_id / departments exist
import Avatar from "@/components/Avatar";
import ProfileActions, { type Relation } from "@/components/ProfileActions";

type Person = { id: number; username: string; student_code: string | null; avatar: string; role: "student" | "teacher"; email: string; phone: string; created_at: string };
type Post = { id: number; content: string; image: string; created_at: string; dept: string | null };

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = db.prepare("SELECT username FROM users WHERE id = ?").get(Number(id)) as { username: string } | undefined;
  return { title: u?.username ?? "Профайл" };
}

const LEVEL = ["", "Анхан", "Дунд", "Ахисан"];

/** A student's or teacher's public profile. Contact details only for friends (same rule as the Friends page). */
export default async function ProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const p = db
    .prepare("SELECT id, username, student_code, avatar, role, email, phone, created_at FROM users WHERE id = ?")
    .get(id) as Person | undefined;
  if (!p) notFound();

  const isMe = p.id === me.id;
  const f = db
    .prepare("SELECT status, requester_id FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)")
    .get(me.id, p.id, p.id, me.id) as { status: string; requester_id: number } | undefined;
  const relation: Relation = isMe ? "me" : !f ? "none" : f.status === "accepted" ? "friends" : f.requester_id === me.id ? "outgoing" : "incoming";

  const skills = db.prepare("SELECT name, level FROM skills WHERE user_id = ? ORDER BY level DESC, name").all(p.id) as { name: string; level: number }[];
  const depts = db
    .prepare("SELECT d.id, d.name FROM department_posters dp JOIN departments d ON d.id = dp.department_id WHERE dp.user_id = ? AND dp.status = 'approved' ORDER BY d.name")
    .all(p.id) as { id: number; name: string }[];
  // Cohort posts are only for that cohort, so a profile shows the public ones (feed-wide and department posts).
  const posts = db
    .prepare(
      `SELECT p.id, p.content, p.image, p.created_at, d.name AS dept FROM posts p LEFT JOIN departments d ON d.id = p.department_id
       WHERE p.user_id = ? AND p.cohort_id IS NULL ORDER BY p.id DESC LIMIT 10`
    )
    .all(p.id) as Post[];
  const showContact = isMe || relation === "friends";

  return (
    <div className="page">
      <div className="page-inner profile-page">
      <section className="card profile-card">
        <span className="person-banner">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.avatar && <img src={p.avatar} alt="" />}
        </span>
        <Avatar user={p} size={96} />
        <h1>{p.username}</h1>
        <p className="person-role">
          {p.role === "teacher" ? "Багш" : "Оюутан"}
          {p.student_code && ` · ${p.student_code}`}
          {depts.length > 0 && ` · ${depts.map((d) => d.name).join(", ")}`}
        </p>
        {showContact && (p.email || p.phone) && (
          <ul className="profile-lines">
            {p.email && <li><Mail size={16} aria-hidden="true" /> {p.email}</li>}
            {p.phone && <li><Phone size={16} aria-hidden="true" /> {p.phone}</li>}
          </ul>
        )}
        <ProfileActions id={p.id} code={p.student_code} relation={relation} />
      </section>

      {skills.length > 0 && (
        <section className="card profile-section">
          <h2>Ур чадвар</h2>
          <div className="chips">
            {skills.map((s) => (
              <span key={s.name} className="chip" title={LEVEL[s.level]}>{s.name}<small> · {LEVEL[s.level]}</small></span>
            ))}
          </div>
        </section>
      )}

      <section className="card profile-section">
        <h2>Сүүлийн нийтлэлүүд</h2>
        {posts.length === 0 ? (
          <p className="empty">Нийтлэл алга.</p>
        ) : (
          <ul className="profile-posts">
            {posts.map((x) => (
              <li key={x.id}>
                <p>{x.content.length > 280 ? x.content.slice(0, 280) + "…" : x.content}</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {x.image && <img src={x.image} alt="" loading="lazy" />}
                <small>{x.created_at.slice(0, 16).replace("T", " ")}{x.dept && ` · ${x.dept}`}</small>
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>
    </div>
  );
}
