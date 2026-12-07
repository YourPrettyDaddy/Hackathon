import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Gamepad2, Mail, Phone, Play } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import "@/lib/community"; // posts.department_id / departments
import "@/lib/games"; // community_games
import Avatar from "@/components/Avatar";
import ProfileActions, { type Relation } from "@/components/ProfileActions";

type Person = { id: number; username: string; student_code: string | null; avatar: string; role: "student" | "teacher"; email: string; phone: string; created_at: string };
type Post = { id: number; content: string; image: string; created_at: string; dept: string | null };
type Friend = { id: number; username: string; avatar: string; student_code: string | null; role: string };
type Game = { id: number; title: string; description: string; hue: number; plays: number };
type Project = { id: number; title: string; description: string; link: string; tags: string };

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = db.prepare("SELECT username FROM users WHERE id = ?").get(Number(id)) as { username: string } | undefined;
  return { title: u?.username ?? "Профайл" };
}

const LEVEL = ["", "Анхан", "Дунд", "Ахисан"];
const FRIENDS_SHOWN = 12;
const safeLink = (u: string) => (/^https?:\/\//i.test(u) ? u : "");

/**
 * A person's profile: who they are, what they can do (skills, projects), what they made (games, posts) and
 * who they know (friends). Contact details only for friends — same rule as the Friends page.
 */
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

  const headline = (db.prepare("SELECT headline FROM skill_profiles WHERE user_id = ?").get(p.id) as { headline: string } | undefined)?.headline ?? "";
  const skills = db.prepare("SELECT name, level FROM skills WHERE user_id = ? ORDER BY level DESC, name").all(p.id) as { name: string; level: number }[];
  const projects = db.prepare("SELECT id, title, description, link, tags FROM projects WHERE user_id = ? ORDER BY id DESC LIMIT 6").all(p.id) as Project[];
  const games = db
    .prepare("SELECT id, title, description, hue, plays FROM community_games WHERE user_id = ? AND published = 1 ORDER BY plays DESC, id DESC")
    .all(p.id) as Game[];
  const friends = db
    .prepare(
      `SELECT u.id, u.username, u.avatar, u.student_code, u.role FROM friendships fr
       JOIN users u ON u.id = CASE WHEN fr.requester_id = @id THEN fr.addressee_id ELSE fr.requester_id END
       WHERE fr.status = 'accepted' AND (fr.requester_id = @id OR fr.addressee_id = @id) ORDER BY u.username`
    )
    .all({ id: p.id }) as Friend[];
  const mutual = isMe ? 0 : friends.filter((x) => x.id !== me.id && isFriendOf(me.id, x.id)).length;
  const depts = db
    .prepare("SELECT d.id, d.name FROM department_posters dp JOIN departments d ON d.id = dp.department_id WHERE dp.user_id = ? AND dp.status = 'approved' ORDER BY d.name")
    .all(p.id) as { id: number; name: string }[];
  // Class (cohort) posts are only for that class, so a profile lists the public ones.
  const postCount = (db.prepare("SELECT COUNT(*) AS n FROM posts WHERE user_id = ? AND cohort_id IS NULL").get(p.id) as { n: number }).n;
  const posts = db
    .prepare(
      `SELECT p.id, p.content, p.image, p.created_at, d.name AS dept FROM posts p LEFT JOIN departments d ON d.id = p.department_id
       WHERE p.user_id = ? AND p.cohort_id IS NULL ORDER BY p.id DESC LIMIT 5`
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
          {headline && <p className="pf-headline">{headline}</p>}

          <dl className="pf-stats">
            <div><dt>Найз</dt><dd>{friends.length}</dd></div>
            <div><dt>Нийтлэл</dt><dd>{postCount}</dd></div>
            <div><dt>Ур чадвар</dt><dd>{skills.length}</dd></div>
            <div><dt>Тоглоом</dt><dd>{games.length}</dd></div>
          </dl>

          {showContact && (p.email || p.phone) && (
            <ul className="profile-lines">
              {p.email && <li><Mail size={16} aria-hidden="true" /> {p.email}</li>}
              {p.phone && <li><Phone size={16} aria-hidden="true" /> {p.phone}</li>}
            </ul>
          )}
          <ProfileActions id={p.id} code={p.student_code} relation={relation} />
        </section>

        <section className="card profile-section">
          <h2>Ур чадвар</h2>
          {skills.length === 0 ? (
            <p className="pf-empty">{isMe ? <>Ур чадвараа <Link href="/skills">Ур чадвар</Link> хэсэгт нэмээрэй.</> : `${p.username} ур чадвараа хараахан нэмээгүй байна.`}</p>
          ) : (
            <ul className="pf-skills">
              {skills.map((s) => (
                <li key={s.name} title={`${s.name} — ${LEVEL[s.level]}`}>
                  <span className="pf-skill-name">{s.name}</span>
                  <span className="pf-level" data-level={s.level} aria-label={LEVEL[s.level]}><i /><i /><i /></span>
                  <span className="pf-level-text">{LEVEL[s.level]}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {projects.length > 0 && (
          <section className="card profile-section">
            <h2>Төслүүд <span className="pf-count">{projects.length}</span></h2>
            <ul className="pf-projects">
              {projects.map((x) => {
                const tags = (() => { try { return (JSON.parse(x.tags) as string[]).slice(0, 4); } catch { return []; } })();
                const link = safeLink(x.link);
                return (
                  <li key={x.id}>
                    <strong>{x.title}</strong>
                    {x.description && <p>{x.description}</p>}
                    {(tags.length > 0 || link) && (
                      <div className="pf-project-foot">
                        {tags.map((t) => <span key={t} className="pf-tag">#{t}</span>)}
                        {link && <a href={link} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} aria-hidden="true" /> Холбоос</a>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {games.length > 0 && (
          <section className="card profile-section">
            <h2>Бүтээсэн тоглоомууд <span className="pf-count">{games.length}</span></h2>
            <ul className="pf-games">
              {games.map((g) => (
                <li key={g.id}>
                  <Link href={`/games?play=u${g.id}`} style={{ "--hue": g.hue } as React.CSSProperties}>
                    <span className="pf-game-art" aria-hidden="true"><Gamepad2 size={22} /></span>
                    <span className="pf-game-text">
                      <strong>{g.title}</strong>
                      <small><Play size={11} aria-hidden="true" /> {g.plays} удаа тоглосон</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="card profile-section">
          <h2>
            Найзууд <span className="pf-count">{friends.length}</span>
            {!isMe && mutual > 0 && <small className="pf-mutual">{mutual} дундын найз</small>}
          </h2>
          {friends.length === 0 ? (
            <p className="pf-empty">{isMe ? "Найз алга. Оюутны кодоор найзаа нэмээрэй." : "Найз алга."}</p>
          ) : (
            <ul className="pf-friends">
              {friends.slice(0, FRIENDS_SHOWN).map((x) => (
                <li key={x.id}>
                  <Link href={`/u/${x.id}`}>
                    <Avatar user={x} size={52} />
                    <span>{x.username}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {friends.length > FRIENDS_SHOWN && <p className="pf-more">+{friends.length - FRIENDS_SHOWN} найз</p>}
        </section>

        <section className="card profile-section">
          <h2>Сүүлийн нийтлэлүүд <span className="pf-count">{postCount}</span></h2>
          {posts.length === 0 ? (
            <p className="pf-empty">Нийтлэл алга.</p>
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

function isFriendOf(a: number, b: number) {
  return !!db
    .prepare("SELECT 1 FROM friendships WHERE status = 'accepted' AND ((requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?))")
    .get(a, b, b, a);
}
