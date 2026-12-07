"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, GraduationCap, ImagePlus, ListFilter, Megaphone, MessageCircle, Newspaper, SearchX, SendHorizontal, SmilePlus, ThumbsUp, Trash2, X } from "lucide-react";
import Avatar from "./Avatar";
import { api, resizeImage, sqlDate, timeAgo, WEEKDAYS, ymd, type PublicUser } from "@/lib/client";

type Comment = { id: number; user_id: number; username: string; avatar: string; content: string; created_at: string };
type Post = {
  id: number; content: string; image: string; created_at: string; mine: boolean;
  cohort: { id: number; name: string } | null;
  mentions: { id: number; username: string }[];
  author: PublicUser;
  reactions: Record<string, number>;
  myReaction: string | null;
  comments: Comment[];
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

const WHEN = [
  { id: "all", label: "Бүгд" },
  { id: "today", label: "Өнөөдөр" },
  { id: "week", label: "Энэ долоо хоног" },
] as const;
const KINDS = [
  { id: "all", label: "Бүх нийтлэл" },
  { id: "class", label: "Ангийн зарлал" },
  { id: "mine", label: "Миний нийтлэл" },
] as const;

export default function Feed({ me }: { me: PublicUser }) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [error, setError] = useState("");
  const [when, setWhen] = useState<(typeof WHEN)[number]["id"]>("all");
  const [kind, setKind] = useState<(typeof KINDS)[number]["id"]>("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    api<{ posts: Post[] }>("/api/feed").then((d) => setPosts(d.posts)).catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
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
      if (kind === "class" && !p.cohort) continue;
      if (kind === "mine" && !p.mine) continue;
      const title = key === today ? "Өнөөдөр" : key === yesterday ? "Өчигдөр" : `${WEEKDAYS[(d.getDay() || 7) - 1]}, ${d.getMonth() + 1}-р сарын ${d.getDate()}`;
      const last = out.at(-1);
      if (last?.key === key) last.posts.push(p);
      else out.push({ key, title, posts: [p] });
    }
    return out;
  }, [posts, when, kind]);

  const filtered = when !== "all" || kind !== "all";

  return (
    <div className="page">
      <div className="page-inner feed">
        <h1 className="sr-only">Мэдээ</h1>
        <Composer me={me} cohorts={cohorts} onPosted={load} />

        <div className="feed-filters">
          <div className="pills" role="group" aria-label="Хугацаагаар шүүх">
            {WHEN.map((w) => (
              <button key={w.id} className="pill" aria-pressed={when === w.id} onClick={() => setWhen(w.id)}>{w.label}</button>
            ))}
          </div>
          <div className="filter-wrap" ref={filterRef}>
            <button className="pill filter-btn" data-on={kind !== "all"} aria-expanded={filterOpen} aria-haspopup="menu" onClick={() => setFilterOpen((o) => !o)}>
              <ListFilter size={16} aria-hidden="true" /> {kind === "all" ? "Шүүлтүүр" : KINDS.find((k) => k.id === kind)!.label}
            </button>
            {filterOpen && (
              <div className="pop menu" role="menu">
                {KINDS.map((k) => (
                  <button key={k.id} role="menuitemradio" aria-checked={kind === k.id} onClick={() => { setKind(k.id); setFilterOpen(false); }}>
                    {k.label}
                    {kind === k.id && <Check size={16} aria-hidden="true" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {error && <div className="alert alert-error" role="alert">{error}</div>}
        {posts === null && !error && <div className="empty">Ачаалж байна…</div>}
        {posts?.length === 0 && (
          <div className="blank">
            <span className="blank-icon" aria-hidden="true"><Newspaper size={24} /></span>
            <strong>Нийтлэл хараахан алга</strong>
            <p>Анхны нийтлэлийг та бичээрэй — ангийнхан тань энд харна.</p>
          </div>
        )}
        {posts && posts.length > 0 && groups.length === 0 && (
          <div className="blank">
            <span className="blank-icon" aria-hidden="true"><SearchX size={24} /></span>
            <strong>Энд нийтлэл алга</strong>
            <p>Сонгосон шүүлтүүрт тохирох нийтлэл олдсонгүй.</p>
            <button className="btn btn-secondary small" style={{ marginTop: 12 }} onClick={() => { setWhen("all"); setKind("all"); }}>Шүүлтүүр арилгах</button>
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

function Composer({ me, cohorts, onPosted }: { me: PublicUser; cohorts: Cohort[]; onPosted: () => void }) {
  const [content, setContent] = useState("");
  const [image, setImage] = useState("");
  const [cohortId, setCohortId] = useState(0);
  const [mentions, setMentions] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const cohort = cohorts.find((c) => c.id === cohortId);
  const ready = !!content.trim() || !!image;

  function autosize() {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 240) + "px";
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

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/feed", "POST", { content, image, cohortId: cohortId || undefined, mentions });
      setContent("");
      setImage("");
      setMentions([]);
      requestAnimationFrame(autosize);
      onPosted();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card composer-card" onSubmit={submit}>
      <div className="composer-row">
        <Avatar user={me} size={44} />
        <label htmlFor="post-input" className="sr-only">Нийтлэл бичих</label>
        <textarea id="post-input" ref={taRef} rows={1} maxLength={3000}
          placeholder={cohort ? `«${cohort.name}» ангид зарлал бичих…` : "Ангийнхантайгаа юм хуваалцаарай…"}
          value={content} onChange={(e) => { setContent(e.target.value); autosize(); }} />
      </div>
      {image && (
        <div className="attach">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="Хавсаргасан зураг" />
          <button type="button" className="icon-btn" onClick={() => setImage("")} aria-label="Зургийг хасах"><X size={16} /></button>
        </div>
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
      <div className="composer-actions">
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />
        <button type="button" className="composer-tool" data-tone="photo" onClick={() => fileRef.current?.click()}><ImagePlus size={18} /> Зураг</button>
        {cohorts.length > 0 && (
          <label className="composer-tool" data-tone="class">
            <Megaphone size={18} aria-hidden="true" />
            <span className="sr-only">Хэнд харагдах</span>
            <select value={cohortId} onChange={(e) => { setCohortId(Number(e.target.value)); setMentions([]); }}>
              <option value={0}>Бүх хүнд</option>
              {cohorts.map((c) => <option key={c.id} value={c.id}>Анги: {c.name}</option>)}
            </select>
          </label>
        )}
        {ready && (
          <button className="btn btn-primary" style={{ marginLeft: "auto" }} disabled={busy}>
            {busy && <span className="spinner" aria-hidden="true" />} Нийтлэх
          </button>
        )}
      </div>
    </form>
  );
}

function PostCard({ post, me, reload }: { post: Post; me: PublicUser; reload: () => void }) {
  const [showComments, setShowComments] = useState(false);
  const [comment, setComment] = useState("");
  const [mine, setMine] = useState(post.myReaction);
  const [counts, setCounts] = useState(post.reactions);
  const [picker, setPicker] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setMine(post.myReaction);
    setCounts(post.reactions);
  }, [post.myReaction, post.reactions]);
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

  async function sendComment(e: React.FormEvent) {
    e.preventDefault();
    if (!comment.trim()) return;
    await api(`/api/feed/${post.id}`, "POST", { comment }).catch(() => {});
    setComment("");
    reload();
  }

  async function remove() {
    await api(`/api/feed/${post.id}`, "DELETE", {}).catch(() => {});
    reload();
  }

  const mentionsMe = post.mentions.some((m) => m.id === me.id);
  const used = REACTIONS.filter((r) => counts[r.type] > 0);
  const total = used.reduce((n, r) => n + counts[r.type], 0);
  const long = post.content.length > 420 || post.content.split("\n").length > 7;

  return (
    <article className="card post" data-mentioned={mentionsMe}>
      <header className="post-head">
        <Avatar user={post.author} size={44} />
        <div className="post-who">
          <div className="post-name">
            <strong>{post.author.username}</strong>
            {post.author.role === "teacher"
              ? <span className="role-chip"><GraduationCap size={13} aria-hidden="true" /> Багш</span>
              : post.author.student_code && <span className="role-chip">{post.author.student_code}</span>}
          </div>
          <div className="post-meta">
            {timeAgo(post.created_at)}
            {post.cohort && <> · <Megaphone size={13} aria-hidden="true" /> {post.cohort.name}</>}
          </div>
        </div>
        {post.mine && (confirming ? (
          <span className="post-confirm">
            <button className="btn btn-danger small" onClick={remove}>Устгах</button>
            <button className="btn btn-ghost small" onClick={() => setConfirming(false)}>Болих</button>
          </span>
        ) : (
          <button className="icon-btn round post-menu" onClick={() => setConfirming(true)} aria-label="Нийтлэл устгах" title="Устгах"><Trash2 size={16} /></button>
        ))}
      </header>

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
      {post.image && <img className="post-image" src={post.image} alt="" loading="lazy" />}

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
        </div>
      </footer>

      {showComments && (
        <div className="comments">
          {post.comments.map((c) => (
            <div key={c.id} className="comment">
              <Avatar user={c} size={32} />
              <div>
                <div className="comment-bubble">
                  <strong>{c.username}</strong>
                  <p>{c.content}</p>
                </div>
                <time>{timeAgo(c.created_at)}</time>
              </div>
            </div>
          ))}
          <form className="comment-form" onSubmit={sendComment}>
            <Avatar user={me} size={32} />
            <label htmlFor={`c-${post.id}`} className="sr-only">Сэтгэгдэл бичих</label>
            <input id={`c-${post.id}`} className="input" placeholder="Сэтгэгдэл бичих…" maxLength={1000} autoComplete="off" value={comment} onChange={(e) => setComment(e.target.value)} />
            <button className="icon-btn round" disabled={!comment.trim()} aria-label="Сэтгэгдэл илгээх"><SendHorizontal size={17} /></button>
          </form>
        </div>
      )}
    </article>
  );
}
