"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BarChart3, Bookmark, Building2, CalendarDays, Check, Download, FileText, GraduationCap, ImagePlus, ListFilter, Megaphone, MessageCircle, Newspaper, Paperclip, Plus, SearchX, SendHorizontal, SmilePlus, Sparkles, ThumbsUp, Trash2, X } from "lucide-react";
import Avatar from "./Avatar";
import ProfileLink from "./ProfileLink";
import StoriesBar from "./Stories";
import Lightbox from "./Lightbox";
import Loader from "./Loader";
import { api, resizeImage, sqlDate, timeAgo, WEEKDAYS, ymd, type PublicUser } from "@/lib/client";

type Comment = {
  id: number; user_id: number; parent_id: number | null; username: string; avatar: string; content: string; created_at: string;
  reactions: Record<string, number>; myReaction: string | null;
};
export type Post = {
  id: number; content: string; image: string; created_at: string; mine: boolean; saved: boolean;
  cohort: { id: number; name: string } | null;
  department: { id: number; name: string; short: string } | null;
  mentions: { id: number; username: string }[];
  author: PublicUser;
  reactions: Record<string, number>;
  myReaction: string | null;
  comments: Comment[];
  poll: { options: { text: string; votes: number }[]; total: number; mine: number | null } | null;
  file: { id: number; name: string; size: number; mime: string } | null;
};
type Cohort = { id: number; name: string; members: PublicUser[] };

/** The reactions people can leave, in the order the picker shows them. */
const REACTIONS = [
  { type: "like", emoji: "👍", label: "Таалагдлаа" },
  { type: "love", emoji: "❤️", label: "Хайртай" },
  { type: "laugh", emoji: "😂", label: "Инээдтэй" },
  { type: "wow", emoji: "😮", label: "Гайхалтай" },
  { type: "sad", emoji: "😢", label: "Харамсалтай" },
  { type: "idea", emoji: "💡", label: "Хэрэгтэй" },
];
const emojiOf = (type: string) => REACTIONS.find((r) => r.type === type)?.emoji ?? "👍";

const TABS = [
  { id: "all", label: "Бүгд" },
  { id: "official", label: "Зарлал" },
  { id: "students", label: "Оюутнууд" },
  { id: "saved", label: "Хадгалсан" },
] as const;
const WHEN = [
  { id: "all", label: "Бүх цаг үе" },
  { id: "today", label: "Өнөөдөр" },
  { id: "week", label: "Энэ долоо хоног" },
] as const;

/** What kind of post this is, for its tag: an announcement to a class, a teacher's post, or a student's. */
function kindOf(p: Post) {
  if (p.cohort) return { tone: "blue", label: "Ангийн зарлал", official: true };
  if (p.author.role === "teacher") return { tone: "green", label: "Багш", official: true };
  return { tone: "purple", label: "Оюутан", official: false };
}

type Day = { classes: { id: number; weekday: number; start_time: string }[]; events: { id: number; title: string; date: string; kind: string }[] };

export default function Feed({ me }: { me: PublicUser }) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [day, setDay] = useState<Day | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("all");
  const [when, setWhen] = useState<(typeof WHEN)[number]["id"]>("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    api<{ posts: Post[] }>("/api/feed").then((d) => setPosts(d.posts)).catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    api<Day>("/api/calendar").then(setDay).catch(() => {});
    if (me.role === "teacher") api<{ cohorts: Cohort[] }>("/api/cohorts").then((d) => setCohorts(d.cohorts)).catch(() => {});
    return () => clearInterval(t);
  }, [load, me.role]);
  useEffect(() => {
    if (!filterOpen) return;
    const onClick = (e: MouseEvent) => !filterRef.current?.contains(e.target as Node) && setFilterOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFilterOpen(false);
    window.addEventListener("mousedown", onClick);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [filterOpen]);

  // Posts under the day they were written, newest day first.
  const groups = useMemo(() => {
    const now = new Date();
    const today = ymd(now);
    const yesterday = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    const weekStart = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() || 7) - 1)));
    const out: { key: string; title: string; posts: Post[] }[] = [];
    for (const p of posts ?? []) {
      const d = sqlDate(p.created_at);
      const key = ymd(d);
      if (when === "today" && key !== today) continue;
      if (when === "week" && key < weekStart) continue;
      if (tab === "official" && !kindOf(p).official) continue;
      if (tab === "students" && kindOf(p).official) continue;
      if (tab === "saved" && !p.saved) continue;
      const title = key === today ? "Өнөөдөр" : key === yesterday ? "Өчигдөр" : `${WEEKDAYS[(d.getDay() || 7) - 1]}, ${d.getMonth() + 1}-р сарын ${d.getDate()}`;
      const last = out.at(-1);
      if (last?.key === key) last.posts.push(p);
      else out.push({ key, title, posts: [p] });
    }
    return out;
  }, [posts, when, tab]);

  const filtered = when !== "all" || tab !== "all";
  const count = (id: string) => (posts ?? []).filter((p) => (id === "official" ? kindOf(p).official : id === "saved" ? p.saved : false)).length;

  // The banner's one line about the day ahead.
  const summary = useMemo(() => {
    if (!day) return "";
    const now = new Date();
    const today = ymd(now);
    const classes = day.classes.filter((c) => c.weekday === (now.getDay() || 7)).length;
    const exam = day.events.filter((e) => e.kind === "exam" && e.date >= today)[0];
    const left = exam ? Math.round((new Date(exam.date + "T00:00:00").getTime() - new Date(today + "T00:00:00").getTime()) / 86400000) : 0;
    const first = classes ? `Өнөөдөр ${classes} хичээлтэй.` : "Өнөөдөр хичээлгүй өдөр.";
    return exam ? `${first} Дараагийн шалгалт ${left === 0 ? "өнөөдөр" : `${left} хоногийн дараа`}: ${exam.title}.` : first;
  }, [day]);
  const firstName = me.username.split(/[.\s]/).filter(Boolean).pop() || me.username;

  return (
    <div className="page">
      <div className="page-inner feed">
        <h1 className="sr-only">Мэдээ</h1>
        <StoriesBar me={me} />

        <section className="hero">
          <div>
            <h2>Сайн уу, {firstName}</h2>
            <p>{summary || "Ангийнхны мэдээ, зарлал, өдрийн хуваарь нэг дор."}</p>
            <div className="hero-actions">
              <Link href="/calendar" className="btn btn-light small"><CalendarDays size={15} /> Хуваарь харах</Link>
              <Link href="/chat" className="btn btn-glass small"><Sparkles size={15} /> AI-аас асуух</Link>
            </div>
          </div>
          <svg className="hero-art" viewBox="0 0 220 150" aria-hidden="true">
            <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
              <path d="M70 52l40-22 40 22-40 22z" /><path d="M70 52v44l40 22V74z" /><path d="M150 52v44l-40 22" />
              <path d="M120 24l34-18 34 18-34 18z" opacity=".55" /><path d="M188 24v36l-34 18V42" opacity=".55" />
              <path d="M24 86l30-16 30 16-30 16z" opacity=".4" /><path d="M24 86v32l30 16v-32" opacity=".4" />
            </g>
          </svg>
        </section>

        <Composer me={me} cohorts={cohorts} onPosted={load} />

        <div className="feed-filters">
          <div className="utabs" role="tablist" aria-label="Нийтлэлийн төрөл">
            {TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
                {t.label}
                {(t.id === "official" || t.id === "saved") && count(t.id) > 0 && <span className="count">{count(t.id)}</span>}
              </button>
            ))}
          </div>
          <div className="filter-wrap" ref={filterRef}>
            <button className="pill filter-btn" data-on={when !== "all"} aria-expanded={filterOpen} aria-haspopup="menu" onClick={() => setFilterOpen((o) => !o)}>
              <ListFilter size={16} aria-hidden="true" /> {when === "all" ? "Шүүлтүүр" : WHEN.find((w) => w.id === when)!.label}
            </button>
            {filterOpen && (
              <div className="pop menu" role="menu">
                {WHEN.map((w) => (
                  <button key={w.id} role="menuitemradio" aria-checked={when === w.id} onClick={() => { setWhen(w.id); setFilterOpen(false); }}>
                    {w.label}
                    {when === w.id && <Check size={16} aria-hidden="true" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {error && <div className="alert alert-error" role="alert">{error}</div>}
        {posts === null && !error && <Loader label="Мэдээ ачаалж байна…" />}
        {posts?.length === 0 && (
          <div className="blank">
            <span className="blank-icon" aria-hidden="true"><Newspaper size={24} /></span>
            <strong>Нийтлэл хараахан алга</strong>
            <p>Анхны нийтлэлийг та бичээрэй — ангийнхан тань энд харна.</p>
          </div>
        )}
        {posts && posts.length > 0 && groups.length === 0 && (
          <div className="blank">
            <span className="blank-icon" aria-hidden="true">{tab === "saved" ? <Bookmark size={24} /> : <SearchX size={24} />}</span>
            <strong>{tab === "saved" ? "Хадгалсан нийтлэл алга" : "Энд нийтлэл алга"}</strong>
            <p>{tab === "saved" ? "Дараа унших нийтлэлээ хавчуургын товчоор хадгалаарай." : "Сонгосон шүүлтүүрт тохирох нийтлэл олдсонгүй."}</p>
            <button className="btn btn-secondary small" style={{ marginTop: 12 }} onClick={() => { setWhen("all"); setTab("all"); }}>Бүх нийтлэл рүү буцах</button>
          </div>
        )}
        {groups.map((g) => (
          <section key={g.key} className="feed-day">
            <h2>{g.title}</h2>
            {g.posts.map((p) => <PostCard key={p.id} post={p} me={me} reload={load} />)}
          </section>
        ))}
        {groups.length > 0 && !filtered && (
          <div className="caught-up">
            <span aria-hidden="true"><Check size={18} strokeWidth={2.5} /></span>
            <strong>Бүгдийг үзлээ</strong>
            <p>Шинэ нийтлэл дээд талд гарч ирнэ.</p>
          </div>
        )}
      </div>
    </div>
  );
}

type Tool = "photo" | "file" | "poll";

/**
 * Post composer. The feed shows a slim prompt; writing happens in a focused dialog (text, photo, file, poll,
 * class audience + mentions for teachers). Closing keeps the draft, so nothing is lost by tapping outside.
 */
function Composer({ me, cohorts, onPosted }: { me: PublicUser; cohorts: Cohort[]; onPosted: () => void }) {
  const [open, setOpen] = useState(false);
  const [content, setContent] = useState("");
  const [image, setImage] = useState("");
  const [file, setFile] = useState<{ id: number; name: string; size: number } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [poll, setPoll] = useState<string[] | null>(null);
  const [cohortId, setCohortId] = useState(0);
  const [mentions, setMentions] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const docRef = useRef<HTMLInputElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const pending = useRef<Tool | null>(null);
  const cohort = cohorts.find((c) => c.id === cohortId);
  const pollOk = !poll || (!!content.trim() && poll.filter((o) => o.trim()).length >= 2);
  const ready = (!!content.trim() || !!image || !!file) && pollOk && !uploading;
  const pollTouched = !!poll && poll.some((o) => o.trim());
  const hasDraft = !!(content.trim() || image || file || pollTouched);
  /** Close the dialog; keep the draft, but an untouched poll isn't a draft — drop it. */
  const close = () => {
    setOpen(false);
    setPoll((p) => (p && !p.some((o) => o.trim()) ? null : p));
    setError("");
  };
  const firstName = me.username.split(/[.\s]/).filter(Boolean).pop() || me.username;

  /** Open the dialog, optionally straight into a tool (pick a photo / file, or start a poll). */
  function start(tool?: Tool) {
    // Pickers open synchronously inside the tap (iOS Safari blocks them a frame later).
    if (tool === "photo") fileRef.current?.click();
    else if (tool === "file") docRef.current?.click();
    else if (tool === "poll" && !poll) setPoll(["", ""]);
    pending.current = tool ?? null;
    setOpen(true);
  }
  useEffect(() => {
    if (!open) return;
    const t = pending.current;
    pending.current = null;
    requestAnimationFrame(() => {
      // Write first (for a poll the text is its question); photo/file pickers are already open.
      const ta = taRef.current;
      if (ta && t !== "photo" && t !== "file") { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
      autosize();
    });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && close();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, busy]);

  function autosize() {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 320) + "px";
  }

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      setImage(await resizeImage(f, 1100, 0.78));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function pickDoc(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 15 * 1024 * 1024) return setError("Файл 15 MB-аас бага байх ёстой.");
    setError("");
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", f);
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Файл хуулж чадсангүй.");
      setFile(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/feed", "POST", {
        content, image, cohortId: cohortId || undefined, mentions,
        fileId: file?.id, poll: poll ? poll.map((o) => o.trim()).filter(Boolean) : undefined,
      });
      setContent("");
      setImage("");
      setFile(null);
      setPoll(null);
      setMentions([]);
      setOpen(false);
      onPosted();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="card composer-card composer-prompt" aria-label="Нийтлэл бичих">
        <div className="composer-row">
          <Avatar user={me} size={44} />
          <button type="button" className="composer-fake" onClick={() => start()} aria-haspopup="dialog">
            {hasDraft ? <><span className="draft-tag">Ноорог</span> {content.trim() || "Хавсралттай нийтлэл"}</> : `Юу бодож байна, ${firstName}?`}
          </button>
        </div>
        <div className="composer-actions">
          <button type="button" className="composer-tool" data-tone="photo" onClick={() => start("photo")}><ImagePlus size={18} /> Зураг</button>
          <button type="button" className="composer-tool" data-tone="file" onClick={() => start("file")}><Paperclip size={18} /> Файл</button>
          <button type="button" className="composer-tool" data-tone="poll" onClick={() => start("poll")}><BarChart3 size={18} /> Санал асуулга</button>
        </div>
      </section>

      {/* Inputs live outside the dialog so a quick-tool click can open the picker while it mounts. */}
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />
      <input ref={docRef} type="file" hidden onChange={pickDoc} accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar,.png,.jpg,.jpeg" />

      {open && (
        <div className="dialog-scrim post-scrim" onClick={() => !busy && close()}>
          <form className="dialog post-dialog" role="dialog" aria-modal="true" aria-labelledby="post-dlg-h" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
            <header className="post-dlg-head">
              <h2 id="post-dlg-h">Нийтлэл үүсгэх</h2>
              <button type="button" className="icon-btn" onClick={close} aria-label="Хаах" disabled={busy}><X size={18} /></button>
            </header>

            <div className="post-dlg-body">
              <div className="post-dlg-who">
                <Avatar user={me} size={40} />
                <span>
                  <strong>{me.username}</strong>
                  {cohorts.length > 0 ? (
                    <label className="audience">
                      <span className="sr-only">Хэнд харагдах</span>
                      <Megaphone size={13} aria-hidden="true" />
                      <select value={cohortId} onChange={(e) => { setCohortId(Number(e.target.value)); setMentions([]); }}>
                        <option value={0}>Бүх хүнд</option>
                        {cohorts.map((c) => <option key={c.id} value={c.id}>Анги: {c.name}</option>)}
                      </select>
                    </label>
                  ) : (
                    <small>Бүх хүнд харагдана</small>
                  )}
                </span>
              </div>

              <label htmlFor="post-input" className="sr-only">{poll ? "Асуулт" : "Нийтлэл"}</label>
              <textarea id="post-input" ref={taRef} className="post-dlg-text" rows={3} maxLength={3000}
                placeholder={poll ? "Асуултаа бичээрэй…" : cohort ? `«${cohort.name}» ангид зарлал бичих…` : `Юу бодож байна, ${firstName}?`}
                value={content} onChange={(e) => { setContent(e.target.value); autosize(); }} />

              {image && (
                <div className="attach post-dlg-image">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image} alt="Хавсаргасан зураг" />
                  <button type="button" className="icon-btn" onClick={() => setImage("")} aria-label="Зургийг хасах"><X size={16} /></button>
                </div>
              )}

              {(file || uploading) && (
                <div className="file-chip">
                  <FileText size={20} aria-hidden="true" />
                  <span><strong>{file?.name ?? "Хуулж байна…"}</strong>{file && <small>{fileSize(file.size)}</small>}</span>
                  {uploading ? <span className="spinner" aria-hidden="true" /> : (
                    <button type="button" className="icon-btn" onClick={() => setFile(null)} aria-label="Файлыг хасах"><X size={16} /></button>
                  )}
                </div>
              )}

              {poll && (
                <fieldset className="poll-edit">
                  <legend><BarChart3 size={14} aria-hidden="true" /> Санал асуулга</legend>
                  <button type="button" className="icon-btn poll-edit-x" onClick={() => setPoll(null)} aria-label="Санал асуулгыг хасах"><X size={16} /></button>
                  {poll.map((o, i) => (
                    <div key={i} className="poll-edit-row">
                      <input id={`poll-opt-${i}`} className="input" maxLength={100} placeholder={`Сонголт ${i + 1}`} value={o} aria-label={`Сонголт ${i + 1}`}
                        onChange={(e) => setPoll(poll.map((x, j) => (j === i ? e.target.value : x)))} />
                      {poll.length > 2 && (
                        <button type="button" className="icon-btn" onClick={() => setPoll(poll.filter((_, j) => j !== i))} aria-label={`Сонголт ${i + 1}-г хасах`}><X size={16} /></button>
                      )}
                    </div>
                  ))}
                  {poll.length < 6 && (
                    <button type="button" className="poll-add" onClick={() => setPoll([...poll, ""])}><Plus size={15} /> Сонголт нэмэх</button>
                  )}
                  {!content.trim() && <span className="help">Асуултаа дээрх талбарт бичнэ.</span>}
                </fieldset>
              )}

              {cohort && cohort.members.length > 0 && (
                <div className="chips" role="group" aria-label="Оюутан дурдах">
                  <span className="chips-label">Дурдах:</span>
                  {cohort.members.map((m) => {
                    const on = mentions.includes(m.id);
                    return (
                      <button type="button" key={m.id} className="chip" aria-pressed={on}
                        onClick={() => setMentions((all) => (on ? all.filter((x) => x !== m.id) : [...all, m.id]))}>
                        @{m.username}
                      </button>
                    );
                  })}
                </div>
              )}
              {error && <div className="alert alert-error" role="alert">{error}</div>}
            </div>

            <footer className="post-dlg-foot">
              <div className="post-dlg-tools" role="group" aria-label="Нийтлэлдээ нэмэх">
                <span>Нийтлэлдээ нэмэх</span>
                <button type="button" className="composer-tool icon-only" data-tone="photo" onClick={() => fileRef.current?.click()} aria-label={image ? "Зураг солих" : "Зураг нэмэх"} title="Зураг"><ImagePlus size={20} /></button>
                <button type="button" className="composer-tool icon-only" data-tone="file" onClick={() => docRef.current?.click()} disabled={uploading} aria-label={file ? "Файл солих" : "Файл хавсаргах"} title="Файл"><Paperclip size={20} /></button>
                <button type="button" className="composer-tool icon-only" data-tone="poll" aria-pressed={!!poll} onClick={() => setPoll(poll ? null : ["", ""])} aria-label={poll ? "Санал асуулгыг хасах" : "Санал асуулга нэмэх"} title="Санал асуулга"><BarChart3 size={20} /></button>
              </div>
              <button className="btn btn-primary btn-block" disabled={!ready || busy}>
                {busy && <span className="spinner" aria-hidden="true" />} Нийтлэх
              </button>
            </footer>
          </form>
        </div>
      )}
    </>
  );
}

/** `onModerate`: a teacher removing someone else's post (in a department). */
export function PostCard({ post, me, reload, onModerate }: { post: Post; me: PublicUser; reload: () => void; onModerate?: () => void }) {
  const [showComments, setShowComments] = useState(post.comments.length > 0 && post.comments.length <= 2);
  const [comment, setComment] = useState("");
  const [replyTo, setReplyTo] = useState<{ id: number; username: string } | null>(null);
  const [mine, setMine] = useState(post.myReaction);
  const [counts, setCounts] = useState(post.reactions);
  const [picker, setPicker] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saved, setSaved] = useState(post.saved);
  const pickerRef = useRef<HTMLDivElement>(null);
  const [burst, setBurst] = useState(0);
  const [zoom, setZoom] = useState(false);
  const zoomTimer = useRef<number | undefined>(undefined);
  /** Tap a photo to see it large — but a double tap stays «❤️», so wait a moment for a second tap. */
  function onImageClick() {
    if (zoomTimer.current) {
      clearTimeout(zoomTimer.current);
      zoomTimer.current = undefined;
      return;
    }
    zoomTimer.current = window.setTimeout(() => {
      zoomTimer.current = undefined;
      setZoom(true);
    }, 280);
  }
  const lastTap = useRef(0);
  useEffect(() => {
    setMine(post.myReaction);
    setCounts(post.reactions);
    setSaved(post.saved);
  }, [post.myReaction, post.reactions, post.saved]);
  useEffect(() => {
    if (!picker) return;
    const onClick = (e: MouseEvent) => !pickerRef.current?.contains(e.target as Node) && setPicker(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPicker(false);
    window.addEventListener("mousedown", onClick);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [picker]);

  async function react(type: string | null) {
    const next = mine === type ? null : type;
    setPicker(false);
    // Optimistic: adjust counts locally, then let the next poll reconcile.
    setCounts((c) => {
      const out = { ...c };
      if (mine) out[mine] = Math.max(0, (out[mine] || 1) - 1);
      if (next) out[next] = (out[next] || 0) + 1;
      return out;
    });
    setMine(next);
    await api(`/api/feed/${post.id}`, "POST", { reaction: next }).catch(reload);
  }

  /** Double-click / double-tap on the post: ❤️ (only ever adds the heart, like Instagram). */
  function heart() {
    setBurst((b) => b + 1);
    if (mine !== "love") react("love");
  }
  function onPostTap(e: React.PointerEvent) {
    if (e.pointerType === "mouse") return; // mouse uses onDoubleClick
    if ((e.target as HTMLElement).closest("button, a, input, textarea, select, .comments, .post-foot")) return;
    const now = Date.now();
    if (now - lastTap.current < 320) {
      lastTap.current = 0;
      heart();
    } else lastTap.current = now;
  }
  function onPostDoubleClick(e: React.MouseEvent) {
    if ((e.target as HTMLElement).closest("button, a, input, textarea, select, .comments, .post-foot")) return;
    window.getSelection()?.removeAllRanges();
    heart();
  }

  async function toggleSave() {
    setSaved(!saved);
    await api(`/api/feed/${post.id}`, "POST", { save: !saved }).catch(() => setSaved(saved));
    reload();
  }

  async function sendComment(e: React.FormEvent) {
    e.preventDefault();
    if (!comment.trim()) return;
    await api(`/api/feed/${post.id}`, "POST", { comment, replyTo: replyTo?.id }).catch(() => {});
    setComment("");
    setReplyTo(null);
    reload();
  }

  /** «Хариулах» on a comment: point the box at it and focus it. */
  function answer(c: Comment) {
    setReplyTo({ id: c.id, username: c.username });
    requestAnimationFrame(() => document.getElementById(`c-${post.id}`)?.focus());
  }

  async function remove() {
    await api(`/api/feed/${post.id}`, "DELETE", {}).catch(() => {});
    reload();
  }

  const mentionsMe = post.mentions.some((m) => m.id === me.id);
  const kind = kindOf(post);
  const used = REACTIONS.filter((r) => counts[r.type] > 0);
  const total = used.reduce((n, r) => n + counts[r.type], 0);
  const long = post.content.length > 420 || post.content.split("\n").length > 7;

  return (
    <article className="card post" data-mentioned={mentionsMe} onDoubleClick={onPostDoubleClick} onPointerUp={onPostTap}>
      {burst > 0 && <span key={burst} className="heart-burst" aria-hidden="true" onAnimationEnd={() => setBurst(0)}>❤️</span>}
      <header className="post-head">
        <ProfileLink id={post.author.id}><Avatar user={post.author} size={44} /></ProfileLink>
        <div className="post-who">
          <div className="post-name">
            <ProfileLink id={post.author.id}><strong>{post.author.username}</strong></ProfileLink>
            <span className="tag" data-tone={kind.tone}>
              {kind.tone === "green" && <GraduationCap size={12} aria-hidden="true" />}
              {kind.tone === "blue" && <Megaphone size={12} aria-hidden="true" />}
              {kind.label}
            </span>
          </div>
          <div className="post-meta">
            {post.author.student_code && <>{post.author.student_code} · </>}
            {timeAgo(post.created_at)}
            {post.cohort && <> · {post.cohort.name}</>}
          </div>
        </div>
        {post.mine ? (confirming ? (
          <span className="post-confirm">
            <button className="btn btn-danger small" onClick={remove}>Устгах</button>
            <button className="btn btn-ghost small" onClick={() => setConfirming(false)}>Болих</button>
          </span>
        ) : (
          <button className="icon-btn round post-menu" onClick={() => setConfirming(true)} aria-label="Нийтлэл устгах" title="Устгах"><Trash2 size={16} /></button>
        )) : onModerate ? (
          <button className="icon-btn round post-menu" onClick={onModerate} aria-label="Нийтлэлийг хасах (багш)" title="Хасах (багш)"><Trash2 size={16} /></button>
        ) : null}
      </header>
      {post.department && (
        <Link href={`/community/${post.department.id}`} className="post-place">
          <Building2 size={13} aria-hidden="true" /> {post.department.name}
        </Link>
      )}

      {post.content && (
        <>
          <p className="post-body" data-clamped={long && !expanded}>{post.content}</p>
          {long && !expanded && <button className="see-more" onClick={() => setExpanded(true)}>Цааш унших</button>}
        </>
      )}
      {post.mentions.length > 0 && (
        <p className="post-mentions">
          {post.mentions.map((m) => <span key={m.id} className="mention" data-me={m.id === me.id}>@{m.username}</span>)}
        </p>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {post.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="post-image zoomable" src={post.image} alt="Нийтлэлийн зураг — томоор харах" loading="lazy" role="button" tabIndex={0}
          onClick={onImageClick} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setZoom(true))} />
      )}
      {zoom && post.image && <Lightbox src={post.image} alt="Нийтлэлийн зураг" close={() => setZoom(false)} />}
      {post.file && (
        <a className="file-chip post-file" href={`/api/uploads/${post.file.id}`} download={post.file.name}>
          <FileText size={22} aria-hidden="true" />
          <span><strong>{post.file.name}</strong><small>{fileSize(post.file.size)} · Татах</small></span>
          <Download size={18} aria-hidden="true" />
        </a>
      )}
      {post.poll && <Poll postId={post.id} poll={post.poll} reload={reload} isAuthor={post.mine} />}

      <footer className="post-foot">
        <div className="react-group" ref={pickerRef} data-mine={!!mine}>
          <button onClick={() => react(mine ?? "like")} aria-pressed={!!mine} aria-label={mine ? "Реакцаа буцаах" : "Таалагдлаа"} title={mine ? "Буцаах" : "Таалагдлаа"}>
            {mine ? <span className="emoji" aria-hidden="true">{emojiOf(mine)}</span> : <ThumbsUp size={17} />}
          </button>
          <button onClick={() => setPicker((p) => !p)} aria-expanded={picker} aria-haspopup="menu" aria-label="Өөр реакц сонгох">
            <SmilePlus size={17} />
          </button>
          {picker && (
            <div className="pop react-pop" role="menu">
              {REACTIONS.map((r) => (
                <button key={r.type} role="menuitemradio" aria-checked={mine === r.type} aria-label={r.label} title={r.label} onClick={() => react(r.type)}>
                  <span className="emoji" aria-hidden="true">{r.emoji}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="post-tally">
          {total > 0 && (
            <span title={used.map((r) => `${r.label}: ${counts[r.type]}`).join(", ")} data-mine={!!mine}>
              <span className="emoji" aria-hidden="true">{used.slice(0, 3).map((r) => r.emoji).join("")}</span> {total}
              <span className="sr-only"> реакц</span>
            </span>
          )}
          <button onClick={() => setShowComments((s) => !s)} aria-expanded={showComments}>
            <MessageCircle size={16} aria-hidden="true" /> {post.comments.length > 0 ? `${post.comments.length} сэтгэгдэл` : "Сэтгэгдэл"}
          </button>
          <button onClick={toggleSave} aria-pressed={saved} className="save-btn">
            <Bookmark size={16} aria-hidden="true" /> {saved ? "Хадгалсан" : "Хадгалах"}
          </button>
        </div>
      </footer>

      {showComments && (
        <div className="comments">
          {post.comments.filter((c) => !c.parent_id).map((c) => {
            const replies = post.comments.filter((r) => r.parent_id === c.id);
            return (
              <div key={c.id} className="comment-thread">
                <CommentItem postId={post.id} c={c} reload={reload} onReply={answer} />
                {replies.length > 0 && (
                  <div className="comment-replies">
                    {replies.map((r) => <CommentItem key={r.id} postId={post.id} c={r} reload={reload} onReply={answer} />)}
                  </div>
                )}
              </div>
            );
          })}
          {replyTo && (
            <div className="reply-banner">
              <span><strong>{replyTo.username}</strong>-д хариулж байна</span>
              <button type="button" className="icon-btn" onClick={() => setReplyTo(null)} aria-label="Хариултыг болих"><X size={14} /></button>
            </div>
          )}
          <form className="comment-form" onSubmit={sendComment}>
            <Avatar user={me} size={32} />
            <label htmlFor={`c-${post.id}`} className="sr-only">{replyTo ? `${replyTo.username}-д хариулах` : "Сэтгэгдэл бичих"}</label>
            <input id={`c-${post.id}`} className="input" placeholder={replyTo ? `${replyTo.username}-д хариулах…` : "Сэтгэгдэл бичих…"} maxLength={1000} autoComplete="off" value={comment} onChange={(e) => setComment(e.target.value)} />
            <button className="icon-btn round" disabled={!comment.trim()} aria-label="Сэтгэгдэл илгээх"><SendHorizontal size={17} /></button>
          </form>
        </div>
      )}
    </article>
  );
}

/** One comment with its own reactions: tap «Таалагдлаа» to like, or open the picker for another reaction. */
function CommentItem({ postId, c, reload, onReply }: { postId: number; c: Comment; reload: () => void; onReply: (c: Comment) => void }) {
  const [mine, setMine] = useState(c.myReaction);
  const [counts, setCounts] = useState(c.reactions ?? {});
  const [picker, setPicker] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setMine(c.myReaction);
    setCounts(c.reactions ?? {});
  }, [c.myReaction, c.reactions]);
  useEffect(() => {
    if (!picker) return;
    const onClick = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setPicker(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPicker(false);
    window.addEventListener("mousedown", onClick);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [picker]);

  async function react(type: string | null) {
    const next = mine === type ? null : type;
    setPicker(false);
    setCounts((o) => {
      const out = { ...o };
      if (mine) out[mine] = Math.max(0, (out[mine] || 1) - 1);
      if (next) out[next] = (out[next] || 0) + 1;
      return out;
    });
    setMine(next);
    await api(`/api/feed/${postId}`, "POST", { commentId: c.id, commentReaction: next }).catch(reload);
  }

  const used = REACTIONS.filter((r) => counts[r.type] > 0);
  const total = used.reduce((n, r) => n + counts[r.type], 0);
  const label = mine ? REACTIONS.find((r) => r.type === mine)?.label ?? "Таалагдлаа" : "Таалагдлаа";

  return (
    <div className="comment">
      <ProfileLink id={c.user_id}><Avatar user={c} size={32} /></ProfileLink>
      <div className="comment-main">
        <div className="comment-bubble">
          <ProfileLink id={c.user_id}><strong>{c.username}</strong></ProfileLink>
          <p>{c.content}</p>
          {total > 0 && (
            <span className="comment-tally" title={used.map((r) => `${r.label}: ${counts[r.type]}`).join(", ")}>
              <span className="emoji" aria-hidden="true">{used.slice(0, 3).map((r) => r.emoji).join("")}</span>
              {total > 1 && <span>{total}</span>}
              <span className="sr-only"> реакц</span>
            </span>
          )}
        </div>
        <div className="comment-actions" ref={ref}>
          <time>{timeAgo(c.created_at)}</time>
          <button className="comment-like" data-type={mine ?? undefined} aria-pressed={!!mine} onClick={() => react(mine ?? "like")}
            aria-label={mine ? `${label} — буцаах` : "Таалагдлаа"} title={mine ? label : "Таалагдлаа"}>
            {mine ? <span className="emoji" aria-hidden="true">{emojiOf(mine)}</span> : <ThumbsUp size={14} aria-hidden="true" />}
          </button>
          <button className="comment-reply" onClick={() => onReply(c)}>Хариулах</button>
          <button className="comment-more" onClick={() => setPicker((p) => !p)} aria-expanded={picker} aria-haspopup="menu" aria-label="Сэтгэгдэлд реакц сонгох">
            <SmilePlus size={14} />
          </button>
          {picker && (
            <div className="pop react-pop comment-pop" role="menu">
              {REACTIONS.map((r) => (
                <button key={r.type} role="menuitemradio" aria-checked={mine === r.type} aria-label={r.label} title={r.label} onClick={() => react(r.type)}>
                  <span className="emoji" aria-hidden="true">{r.emoji}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const fileSize = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** A post's poll: choose one option (tap it again to take your vote back), results as bars once you've voted. */
function Poll({ postId, poll, reload, isAuthor }: { postId: number; poll: NonNullable<Post["poll"]>; reload: () => void; isAuthor: boolean }) {
  const [view, setView] = useState(poll);
  useEffect(() => setView(poll), [poll]);
  const voted = view.mine !== null;
  // Results show once you have voted — and always to the person who asked.
  const showResults = voted || isAuthor;

  async function vote(i: number) {
    const next = view.mine === i ? null : i;
    // Optimistic update
    setView((v) => {
      const options = v.options.map((o, j) => ({ ...o, votes: o.votes - (v.mine === j ? 1 : 0) + (next === j ? 1 : 0) }));
      return { options, total: options.reduce((a, o) => a + o.votes, 0), mine: next };
    });
    await api(`/api/feed/${postId}`, "POST", { vote: next }).catch(() => {});
    reload();
  }

  return (
    <div className="poll" role="group" aria-label="Санал асуулга">
      {view.options.map((o, i) => {
        const pct = view.total ? Math.round((o.votes / view.total) * 100) : 0;
        return (
          <button key={i} className="poll-opt" data-voted={showResults} aria-pressed={view.mine === i} onClick={() => vote(i)}>
            {showResults && <span className="poll-bar" style={{ width: `${pct}%` }} aria-hidden="true" />}
            <span className="poll-text">{view.mine === i && <Check size={15} aria-hidden="true" />} {o.text}</span>
            {showResults && <span className="poll-pct">{pct}%</span>}
          </button>
        );
      })}
      <small className="poll-meta">{view.total} санал{isAuthor ? " · Таны санал асуулга" : ""}{voted ? " · Дахин дарж саналаа буцаана" : isAuthor ? "" : " · Сонголтоо дарна уу"}</small>
    </div>
  );
}
