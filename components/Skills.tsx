"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Award, Check, Clock, ExternalLink, FolderGit2, MessageCircle, Plus, RotateCcw, Rocket, Search, Send, Trash2, UserPlus, Users, X } from "lucide-react";
import Avatar from "./Avatar";
import Loader from "./Loader";
import { api, type PublicUser } from "@/lib/client";
import { useSuccessToast } from "@/lib/toast";

type Skill = { id: number; name: string; level: number };
type JoinRequest = { id: number; role: string; status: "pending" | "accepted"; person_id: number; username: string; student_code: string | null; avatar: string };
type Project = { id: number; title: string; description: string; link: string; tags: string[]; roles: string[]; requests?: JoinRequest[] };
type Person = PublicUser & { headline: string; chatReady: boolean; skills: Skill[]; projects: Project[]; relation: "friend" | "pending" | "none" };
type OpenProject = Omit<Project, "requests"> & { owner: PublicUser; myRequest: { status: "pending" | "accepted" | "declined"; role: string } | null };
type Data = {
  me: { headline: string; skills: Skill[]; projects: Project[] };
  top: { name: string; count: number }[];
  people: Person[];
  openProjects: OpenProject[];
  demoReset: boolean;
};
type Modal = { kind: "project" } | { kind: "chat"; person: Person } | { kind: "join"; project: OpenProject } | null;

const LEVELS = ["Анхан", "Дунд", "Ахисан"];
const nextLevel = (l: number) => (l % 3) + 1; // Анхан → Дунд → Ахисан → Анхан
/** A steady tint per word, so the same skill or project keeps its colour everywhere. */
const hueOf = (s: string) => [...s.toLowerCase()].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 11);
const tint = (s: string) => ({ "--hue": hueOf(s) }) as React.CSSProperties;
const splitList = (s: string) => s.split(",").map((t) => t.trim().replace(/^#/, "")).filter(Boolean);

/**
 * Teammate matching: a person matches a query when any word of it (trimmed of the last couple
 * of letters, so «дизайнер» finds «дизайн») appears in their skills, headline, name or the
 * roles their projects need.
 */
function matches(p: Person, query: string) {
  const words = query.toLowerCase().split(/[\s,]+/).filter((w) => w.length >= 2);
  if (!words.length) return true;
  const hay = [p.username, p.headline, ...p.skills.map((s) => s.name), ...p.projects.flatMap((x) => [...x.roles, ...x.tags])].join(" ").toLowerCase();
  return words.some((w) => hay.includes(w.length > 4 ? w.slice(0, w.length - 2) : w));
}

type SkillTab = "me" | "projects" | "people";

export default function Skills({ me }: { me: PublicUser }) {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [skillFilter, setSkillFilter] = useState("");
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState<Modal>(null);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  useSuccessToast(status, () => setStatus(null));
  // The page is split into tabs; the choice lives in ?tab= so links and refresh keep it.
  const [tab, setTabState] = useState<SkillTab>("me");
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "projects" || t === "people") setTabState(t);
  }, []);
  const setTab = (t: SkillTab) => {
    setTabState(t);
    const u = new URL(window.location.href);
    if (t === "me") u.searchParams.delete("tab");
    else u.searchParams.set("tab", t);
    window.history.replaceState(null, "", u.pathname + u.search);
  };

  const load = useCallback(() => api<Data>("/api/skills").then(setData).catch((e) => setStatus({ ok: false, text: e.message })), []);
  useEffect(() => {
    load();
  }, [load]);

  /** Run a change, show its result, then reload. Returns true on success. */
  async function change(fn: () => Promise<unknown>, done?: string) {
    try {
      await fn();
      setStatus(done ? { ok: true, text: done } : null);
      await load();
      return true;
    } catch (e) {
      setStatus({ ok: false, text: (e as Error).message });
      await load(); // undo any optimistic change
      return false;
    }
  }

  /** Add a skill, or set the level of one you have. The list and counters update at once. */
  function setSkill(name: string, level: number) {
    setData((d) => {
      if (!d) return d;
      const has = d.me.skills.some((s) => s.name.toLowerCase() === name.toLowerCase());
      const skills = has
        ? d.me.skills.map((s) => (s.name.toLowerCase() === name.toLowerCase() ? { ...s, level } : s))
        : [...d.me.skills, { id: -Date.now(), name, level }];
      return { ...d, me: { ...d.me, skills } };
    });
    return change(() => api("/api/skills", "POST", { action: "skill", name, level }));
  }
  function removeSkill(s: Skill) {
    setData((d) => d && { ...d, me: { ...d.me, skills: d.me.skills.filter((x) => x.id !== s.id) } });
    return change(() => api("/api/skills", "DELETE", { kind: "skill", id: s.id }));
  }

  async function resetDemo() {
    if (!window.confirm("Ур чадвар, төсөл, хүсэлтүүдийг бүх хэрэглэгчийнх нь жишээ өгөгдөл рүү буцаах уу?")) return;
    setSkillFilter("");
    setQuery("");
    await change(() => api("/api/demo/reset", "POST"), "Демо өгөгдөл сэргээгдлээ.");
  }

  const people = useMemo(() => {
    if (!data) return [];
    return data.people.filter(
      (p) => (!skillFilter || p.skills.some((s) => s.name.toLowerCase() === skillFilter.toLowerCase())) && matches(p, query)
    );
  }, [data, skillFilter, query]);

  if (!data) return <Loader page />;
  const { skills, projects } = data.me;
  const advanced = skills.filter((s) => s.level === 3).length;
  const myRoles = [...new Set(projects.flatMap((p) => p.roles))];

  return (
    <div className="page">
      <div className="page-inner skills-page">
        <header className="skills-head">
          <h1>Ур чадвар</h1>
          <p>Эзэмшсэн ур чадвар, хийсэн төслөө бүртгэж, ижил сонирхолтой оюутнуудтай холбогдоорой.</p>
        </header>
        {status && !status.ok && (
          <div className={`alert ${status.ok ? "alert-success" : "alert-error"}`} role={status.ok ? "status" : "alert"}>
            <span style={{ flex: 1 }}>{status.text}</span>
            <button className="icon-btn" onClick={() => setStatus(null)} aria-label="Хаах"><X size={15} /></button>
          </div>
        )}

        <div className="utabs sk-tabs" role="tablist" aria-label="Ур чадварын хэсгүүд">
          <button role="tab" id="sk-tab-me" aria-selected={tab === "me"} aria-controls="sk-panel" onClick={() => setTab("me")}>
            <Award size={15} aria-hidden="true" /> Ур чадвар
          </button>
          <button role="tab" id="sk-tab-projects" aria-selected={tab === "projects"} aria-controls="sk-panel" onClick={() => setTab("projects")}>
            <Rocket size={15} aria-hidden="true" /> Баг хайж буй төслүүд {data.openProjects.length > 0 && <span className="count">{data.openProjects.length}</span>}
          </button>
          <button role="tab" id="sk-tab-people" aria-selected={tab === "people"} aria-controls="sk-panel" onClick={() => setTab("people")}>
            <Users size={15} aria-hidden="true" /> Холбогдох {data.people.length > 0 && <span className="count">{data.people.length}</span>}
          </button>
        </div>

        <div id="sk-panel" role="tabpanel" aria-labelledby={`sk-tab-${tab}`} className="sk-panel">
        {tab === "me" && (<>
        <div className="skills-top">
          <section className="card sk-profile" aria-label="Миний профайл">
            <div className="sk-who">
              <Avatar user={me} size={56} />
              <div>
                <strong>{me.username}</strong>
                <small>{me.role === "teacher" ? "Багш" : me.student_code}</small>
              </div>
            </div>
            <Headline value={data.me.headline} onSave={(headline) => change(() => api("/api/skills", "POST", { action: "headline", headline }))} />
            <dl className="sk-stats" id="sk-counters">
              <div><dt>Ур чадвар</dt><dd>{skills.length}</dd></div>
              <div><dt>Төсөл</dt><dd>{projects.length}</dd></div>
              <div><dt>Ахисан</dt><dd>{advanced}</dd></div>
            </dl>
          </section>

          <section className="card sk-tracker" aria-labelledby="sk-mine">
            <h2 id="sk-mine" className="sk-title"><Award size={17} aria-hidden="true" /> Миний ур чадвар</h2>
            {skills.length === 0 ? (
              <p className="sk-empty">Эхний ур чадвараа нэмээрэй: жишээ нь «Python», «Excel», «UI дизайн», «Илтгэх ур чадвар».</p>
            ) : (
              <ul className="sk-list" id="sk-list">
                {skills.map((s) => (
                  <li key={s.id}>
                    <span className="sk-name">{s.name}</span>
                    <span className="sk-level" role="group" aria-label={`${s.name}: ${LEVELS[s.level - 1]}`}>
                      {LEVELS.map((label, i) => (
                        <button key={label} data-on={i < s.level} aria-pressed={i + 1 === s.level} title={label} aria-label={`${s.name} — ${label}`}
                          onClick={() => setSkill(s.name, i + 1)} />
                      ))}
                    </span>
                    <button className="sk-cycle" data-level={s.level} onClick={() => setSkill(s.name, nextLevel(s.level))}
                      title="Дарж түвшин солих" aria-label={`${s.name}: ${LEVELS[s.level - 1]}. Дараагийн түвшин: ${LEVELS[nextLevel(s.level) - 1]}`}>
                      {LEVELS[s.level - 1]}
                    </button>
                    <button className="icon-btn sk-del" aria-label={`${s.name}-г устгах`} onClick={() => removeSkill(s)}><X size={14} /></button>
                  </li>
                ))}
              </ul>
            )}
            <AddSkill existing={skills} onAdd={setSkill} />
          </section>
        </div>

        <section aria-labelledby="sk-projects">
          <h2 id="sk-projects" className="sk-h2">Миний төслүүд <small>{projects.length}</small></h2>
          <div className="project-grid" id="sk-project-grid">
            {projects.map((p) => (
              <ProjectCard key={p.id} project={p}
                onRemove={() => window.confirm(`«${p.title}» төслийг устгах уу?`) && change(() => api("/api/skills", "DELETE", { kind: "project", id: p.id }))}
                onAnswer={(r, accept) => change(() => api("/api/skills", "POST", { action: "answer", requestId: r.id, accept }), accept ? `${r.username} багт нэгдлээ.` : "Татгалзлаа.")} />
            ))}
            <button className="project-card project-new" id="sk-add-project" onClick={() => setModal({ kind: "project" })}>
              <span className="blank-icon" aria-hidden="true"><Plus size={22} /></span>
              <strong>Төсөл нэмэх</strong>
              <small>Бие даалт, хакатон, хувийн төсөл</small>
            </button>
          </div>
        </section>
        </>)}

        {tab === "projects" && (
          <section aria-labelledby="sk-open">
            <h2 id="sk-open" className="sk-h2 sr-only">Баг хайж буй төслүүд</h2>
            {data.openProjects.length === 0 ? (
              <div className="blank">
                <span className="blank-icon" aria-hidden="true"><Rocket size={24} /></span>
                <strong>Одоогоор баг хайж буй төсөл алга</strong>
                <p>Өөрийн төсөлдөө хэрэгтэй үүргээ нэмбэл бусад оюутнууд энд харж, нэгдэх хүсэлт илгээнэ.</p>
                <button className="btn btn-soft small" onClick={() => setTab("me")}>Миний төслүүд рүү</button>
              </div>
            ) : (
              <div className="project-grid">
                {data.openProjects.map((p) => (
                  <OpenProjectCard key={p.id} project={p} onJoin={() => setModal({ kind: "join", project: p })} />
                ))}
              </div>
            )}
          </section>
        )}

        {tab === "people" && (
        <section aria-labelledby="sk-people">
          <div className="sk-people-head">
            <h2 id="sk-people" className="sk-h2"><Users size={17} aria-hidden="true" /> Холбогдох <small>{people.length}/{data.people.length}</small></h2>
            <div className="sk-match">
              <Search size={16} aria-hidden="true" />
              <label htmlFor="sk-match" className="sr-only">Ур чадвар, үүрэг эсвэл нэрээр багийн гишүүн хайх</label>
              <input id="sk-match" className="input" type="search" placeholder="Багийн гишүүн хайх: «Python», «дизайнер», «Excel»…" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            {myRoles.length > 0 && (
              <div className="sk-chips" role="group" aria-label="Миний төсөлд хэрэгтэй үүргээр хайх">
                <span className="sk-chips-label">Миний төсөлд хэрэгтэй:</span>
                {myRoles.map((r) => (
                  <button key={r} className="sk-chip sk-chip-role" aria-pressed={query === r} onClick={() => setQuery(query === r ? "" : r)}>{r}</button>
                ))}
              </div>
            )}
            <div className="sk-chips" id="sk-filters" role="group" aria-label="Ур чадвараар шүүх">
              <button className="sk-chip" aria-pressed={!skillFilter} onClick={() => setSkillFilter("")}>Бүгд</button>
              {data.top.map((t) => (
                <button key={t.name} className="sk-chip" aria-pressed={skillFilter.toLowerCase() === t.name.toLowerCase()}
                  onClick={() => setSkillFilter(skillFilter.toLowerCase() === t.name.toLowerCase() ? "" : t.name)}>
                  {t.name} <small>{t.count}</small>
                </button>
              ))}
            </div>
          </div>
          {people.length === 0 ? (
            <div className="blank">
              <span className="blank-icon" aria-hidden="true"><Rocket size={24} /></span>
              <strong>{data.people.length ? "Тохирох хүн олдсонгүй" : "Одоогоор хэн ч ур чадвараа нэмээгүй"}</strong>
              <p>{data.people.length ? "Шүүлтүүрээ өөрчлөөд үзээрэй." : "Ур чадвараа нэмсэн оюутнууд энд харагдана."}</p>
              {(skillFilter || query) && <button className="btn btn-soft small" onClick={() => { setSkillFilter(""); setQuery(""); }}>Шүүлтүүр арилгах</button>}
            </div>
          ) : (
            <div className="sk-people" id="sk-people-grid">
              {people.map((p) => (
                <PersonCard key={p.id} person={p} highlight={skillFilter} mySkills={skills}
                  onChat={() => setModal({ kind: "chat", person: p })}
                  onRequest={() => change(() => api("/api/friends", "POST", { code: p.student_code }), `${p.username}-д найзын хүсэлт илгээлээ.`)} />
              ))}
            </div>
          )}
        </section>
        )}
        </div>

        {data.demoReset && (
          <footer className="sk-demo">
            <span>Демо үзүүлэхэд: ур чадвар, төсөл, хүсэлтүүдийг жишээ өгөгдөл рүү буцаана.</span>
            <button className="btn btn-ghost small" id="sk-demo-reset" onClick={resetDemo}><RotateCcw size={14} /> Демо сэргээх</button>
          </footer>
        )}
      </div>

      {modal?.kind === "project" && (
        <ProjectModal onClose={() => setModal(null)}
          onSave={async (p) => (await change(() => api("/api/skills", "POST", { action: "project", ...p }), `«${p.title}» төсөл нэмэгдлээ.`)) && setModal(null)} />
      )}
      {modal?.kind === "join" && (
        <JoinModal project={modal.project} onClose={() => setModal(null)}
          onSend={async (role) => (await change(() => api("/api/skills", "POST", { action: "join", projectId: modal.project.id, role }), `${modal.project.owner.username}-д нэгдэх хүсэлт илгээлээ.`)) && setModal(null)} />
      )}
      {modal?.kind === "chat" && (
        <ChatModal person={modal.person} mySkills={skills} onClose={() => setModal(null)}
          onSend={(text) => {
            sessionStorage.setItem(`hub:draft:${modal.person.id}`, text);
            router.push(`/messages?with=${modal.person.id}`);
          }} />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- pieces */

function Headline({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const save = () => draft.trim() !== value && onSave(draft.trim());
  return (
    <>
      <label htmlFor="sk-headline" className="sr-only">Товч танилцуулга</label>
      <input id="sk-headline" className="input sk-headline" maxLength={120} placeholder="Товч танилцуулга: жишээ нь «Өгөгдлийн шинжээч болох зорилготой»"
        value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
    </>
  );
}

function AddSkill({ existing, onAdd }: { existing: Skill[]; onAdd: (name: string, level: number) => Promise<boolean> }) {
  const [name, setName] = useState("");
  const [level, setLevel] = useState(1);
  const known = existing.find((s) => s.name.toLowerCase() === name.trim().toLowerCase());
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (await onAdd(known?.name ?? name.trim(), level)) {
      setName("");
      setLevel(1);
    }
  }
  return (
    <form className="sk-add" onSubmit={submit}>
      <label htmlFor="sk-name" className="sr-only">Ур чадварын нэр</label>
      <input id="sk-name" className="input" maxLength={40} placeholder="Ур чадвар нэмэх" value={name} onChange={(e) => setName(e.target.value)} />
      <label htmlFor="sk-lvl" className="sr-only">Түвшин</label>
      <select id="sk-lvl" className="input" value={level} onChange={(e) => setLevel(Number(e.target.value))}>
        {LEVELS.map((l, i) => <option key={l} value={i + 1}>{l}</option>)}
      </select>
      <button className="btn btn-primary" disabled={!name.trim()}><Plus size={16} /> {known ? "Шинэчлэх" : "Нэмэх"}</button>
    </form>
  );
}

function ProjectBody({ p }: { p: Omit<Project, "requests"> }) {
  return (
    <>
      <h3>{p.title}</h3>
      {p.description && <p>{p.description}</p>}
      {p.roles.length > 0 && (
        <div className="project-roles">
          <span>Хайж буй:</span>
          <ul>{p.roles.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
      {p.tags.length > 0 && <ul className="project-tags">{p.tags.map((t) => <li key={t} style={tint(t)}>#{t}</li>)}</ul>}
      {p.link && (
        <a href={p.link} target="_blank" rel="noopener noreferrer" className="project-link"><ExternalLink size={13} aria-hidden="true" /> Төслийг үзэх</a>
      )}
    </>
  );
}

function ProjectCard({ project: p, onRemove, onAnswer }: { project: Project; onRemove: () => void; onAnswer: (r: JoinRequest, accept: boolean) => void }) {
  const pending = p.requests?.filter((r) => r.status === "pending") ?? [];
  const team = p.requests?.filter((r) => r.status === "accepted") ?? [];
  return (
    <article className="project-card">
      <div className="project-band" style={tint(p.title)}>
        <FolderGit2 size={22} aria-hidden="true" />
        <button className="icon-btn project-del" onClick={onRemove} aria-label={`«${p.title}» төслийг устгах`}><Trash2 size={15} /></button>
      </div>
      <div className="project-body">
        <ProjectBody p={p} />
        {team.length > 0 && <p className="project-team">Баг: {team.map((r) => `${r.username}${r.role ? ` (${r.role})` : ""}`).join(", ")}</p>}
        {pending.length > 0 && (
          <ul className="project-requests" aria-label="Нэгдэх хүсэлт">
            {pending.map((r) => (
              <li key={r.id}>
                <Avatar user={{ username: r.username, avatar: r.avatar }} size={28} />
                <span><strong>{r.username}</strong><small>{r.role || "Нэгдэх хүсэлт"}</small></span>
                <button className="icon-btn round accept" onClick={() => onAnswer(r, true)} aria-label={`${r.username}-г багт авах`}><Check size={15} /></button>
                <button className="icon-btn round" onClick={() => onAnswer(r, false)} aria-label={`${r.username}-д татгалзах`}><X size={15} /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}

function OpenProjectCard({ project: p, onJoin }: { project: OpenProject; onJoin: () => void }) {
  const req = p.myRequest;
  return (
    <article className="project-card">
      <div className="project-band" style={tint(p.title)}><FolderGit2 size={22} aria-hidden="true" /></div>
      <div className="project-body">
        <div className="project-owner">
          <Avatar user={p.owner} size={24} />
          <span>{p.owner.username}</span>
        </div>
        <ProjectBody p={p} />
        <div className="project-actions">
          {req?.status === "accepted" ? (
            <span className="ad-status" data-status="accepted">Багт орсон{req.role && ` · ${req.role}`}</span>
          ) : req?.status === "pending" ? (
            <span className="pending"><Clock size={13} aria-hidden="true" /> Хүсэлт илгээсэн{req.role && ` · ${req.role}`}</span>
          ) : (
            <button className="btn btn-primary small" onClick={onJoin}><UserPlus size={14} /> {req?.status === "declined" ? "Дахин хүсэлт илгээх" : "Нэгдэх хүсэлт"}</button>
          )}
        </div>
      </div>
    </article>
  );
}

function PersonCard({ person: p, highlight, mySkills, onChat, onRequest }: { person: Person; highlight: string; mySkills: Skill[]; onChat: () => void; onRequest: () => void }) {
  const shared = new Set(mySkills.map((s) => s.name.toLowerCase()));
  const roles = [...new Set(p.projects.flatMap((x) => x.roles))];
  return (
    <article className="card sk-person">
      <header>
        <Avatar user={p} size={44} />
        <div>
          <strong>{p.username}</strong>
          <small>{p.role === "teacher" ? "Багш" : p.student_code}{p.projects.length > 0 && ` · ${p.projects.length} төсөл`}</small>
        </div>
      </header>
      {p.headline && <p className="sk-person-line">{p.headline}</p>}
      {p.skills.length > 0 && (
        <ul className="sk-tags">
          {p.skills.map((s) => (
            <li key={s.id} data-match={!!highlight && s.name.toLowerCase() === highlight.toLowerCase()} data-shared={shared.has(s.name.toLowerCase())} title={LEVELS[s.level - 1]}>
              {s.name}<i aria-label={LEVELS[s.level - 1]}>{"•".repeat(s.level)}</i>
            </li>
          ))}
        </ul>
      )}
      {roles.length > 0 && <p className="sk-person-roles"><strong>Хайж буй:</strong> {roles.join(", ")}</p>}
      {p.projects.length > 0 && (
        <ul className="sk-person-projects">
          {p.projects.slice(0, 3).map((pr) => (
            <li key={pr.id}>
              <FolderGit2 size={14} aria-hidden="true" />
              {pr.link ? <a href={pr.link} target="_blank" rel="noopener noreferrer">{pr.title}</a> : <span>{pr.title}</span>}
            </li>
          ))}
        </ul>
      )}
      <div className="sk-person-actions">
        {p.relation === "friend" && <button className="btn btn-soft small" onClick={onChat}><MessageCircle size={14} /> Чат бичих</button>}
        {p.relation === "pending" && <span className="pending"><Clock size={13} aria-hidden="true" /> Хүсэлт хүлээгдэж байна</span>}
        {p.relation === "none" && p.student_code && <button className="btn btn-primary small" onClick={onRequest}><UserPlus size={14} /> Найз нэмэх</button>}
      </div>
    </article>
  );
}

/* ---------------------------------------------------------------- modals */

/** A native <dialog>: Esc and the close button close it, focus stays inside while open. */
function Modal({ id, title, onClose, children }: { id: string; title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    // No close() on cleanup: Strict Mode re-runs effects, and close() would fire onClose.
    // Unmounting removes the dialog (and its backdrop) anyway.
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} id={id} className="sk-modal" aria-labelledby={`${id}-title`} onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}>
      <div className="sk-modal-body">
        <header className="sk-modal-head">
          <h2 id={`${id}-title`}>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Хаах"><X size={18} /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

function ProjectModal({ onClose, onSave }: { onClose: () => void; onSave: (p: { title: string; description: string; link: string; tags: string[]; roles: string[] }) => void }) {
  const [form, setForm] = useState({ title: "", description: "", link: "", tags: "", roles: "" });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  return (
    <Modal id="sk-project-modal" title="Төсөл нэмэх" onClose={onClose}>
      <form className="sk-form" onSubmit={(e) => {
        e.preventDefault();
        onSave({ title: form.title.trim(), description: form.description.trim(), link: form.link.trim(), tags: splitList(form.tags), roles: splitList(form.roles) });
      }}>
        <label>Төслийн нэр<input className="input" required maxLength={120} value={form.title} onChange={set("title")} autoFocus /></label>
        <label>Товч тайлбар<textarea className="input" rows={3} maxLength={600} value={form.description} onChange={set("description")} /></label>
        <label>Хэрэгтэй үүрэг <span className="ad-opt">(таслалаар, заавал биш)</span>
          <input className="input" placeholder="Frontend хөгжүүлэгч, Дизайнер, Илтгэгч" value={form.roles} onChange={set("roles")} />
        </label>
        <label>Шошго <span className="ad-opt">(таслалаар)</span><input className="input" placeholder="python, дизайн, судалгаа" value={form.tags} onChange={set("tags")} /></label>
        <label>Холбоос <span className="ad-opt">(заавал биш)</span><input className="input" type="url" placeholder="https://github.com/…" value={form.link} onChange={set("link")} /></label>
        <div className="project-form-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Болих</button>
          <button className="btn btn-primary" disabled={!form.title.trim()}>Хадгалах</button>
        </div>
      </form>
    </Modal>
  );
}

function JoinModal({ project: p, onClose, onSend }: { project: OpenProject; onClose: () => void; onSend: (role: string) => void }) {
  const [role, setRole] = useState(p.roles[0] ?? "");
  return (
    <Modal id="sk-join-modal" title="Төсөлд нэгдэх" onClose={onClose}>
      <form className="sk-form" onSubmit={(e) => { e.preventDefault(); onSend(role); }}>
        <p className="sk-modal-lead"><strong>{p.title}</strong> · {p.owner.username}</p>
        {p.roles.length > 0 && (
          <fieldset className="sk-roles">
            <legend>Ямар үүргээр нэгдэх вэ?</legend>
            {p.roles.map((r) => (
              <label key={r} className="sk-role-option">
                <input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} /> {r}
              </label>
            ))}
          </fieldset>
        )}
        <p className="help">{p.owner.username}-д мэдэгдэл очно. Зөвшөөрвөл та багийн гишүүнээр харагдана.</p>
        <div className="project-form-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Болих</button>
          <button className="btn btn-primary"><Send size={15} /> Хүсэлт илгээх</button>
        </div>
      </form>
    </Modal>
  );
}

function ChatModal({ person: p, mySkills, onClose, onSend }: { person: Person; mySkills: Skill[]; onClose: () => void; onSend: (text: string) => void }) {
  const mine = new Set(mySkills.map((s) => s.name.toLowerCase()));
  const shared = p.skills.filter((s) => mine.has(s.name.toLowerCase()));
  const best = [...p.skills].sort((a, b) => b.level - a.level)[0];
  const roles = [...new Set(p.projects.flatMap((x) => x.roles))];
  const starters = [
    "Сайн уу! Хамтдаа төсөл хийх үү?",
    best && `${best.name}-ийн талаар зөвлөгөө авч болох уу?`,
    roles[0] && `Таны төсөлд «${roles[0]}» үүргээр нэгдмээр байна.`,
  ].filter(Boolean) as string[];
  const [text, setText] = useState(starters[0]);

  return (
    <Modal id="sk-chat-modal" title="Чат бичих" onClose={onClose}>
      <div className="sk-chat-who">
        <Avatar user={p} size={48} />
        <div>
          <strong>{p.username}</strong>
          <small>{p.headline || p.student_code}</small>
        </div>
      </div>
      {shared.length > 0 && <p className="sk-chat-shared">Та хоёрын нийтлэг ур чадвар: {shared.map((s) => s.name).join(", ")}</p>}
      <form className="sk-form" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onSend(text.trim()); }}>
        <div className="sk-chips" role="group" aria-label="Бэлэн мессеж">
          {starters.map((s) => <button key={s} type="button" className="sk-chip" aria-pressed={text === s} onClick={() => setText(s)}>{s}</button>)}
        </div>
        <label>Мессеж<textarea className="input" rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} autoFocus /></label>
        {p.chatReady ? (
          <p className="help">Чат end-to-end шифрлэлттэй тул «Чат» хэсэгт нээгдэж, мессеж тань бичигдсэн байдлаар хүлээж байна — тэндээс илгээнэ.</p>
        ) : (
          <p className="sk-chat-wait" role="status">{p.username} нэг ч удаа нэвтэрч чатын түлхүүрээ үүсгээгүй байна. Нэвтэрсний дараа энэ мессеж илгээх боломжтой болно.</p>
        )}
        <div className="project-form-actions">
          <Link href={`/messages?with=${p.id}`} className="btn btn-ghost">Бүх чат</Link>
          <button className="btn btn-primary" disabled={!text.trim() || !p.chatReady}><Send size={15} /> Чатад үргэлжлүүлэх</button>
        </div>
      </form>
    </Modal>
  );
}
