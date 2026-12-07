"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Building2, Heart, ImagePlus, Laugh, Lightbulb, MessageCircle, Megaphone, Send, ThumbsUp, Trash2, X } from "lucide-react";
import Avatar from "./Avatar";
import { api, resizeImage, timeAgo, type PublicUser } from "@/lib/client";

type Comment = { id: number; user_id: number; username: string; avatar: string; content: string; created_at: string };
export type Post = {
  id: number; content: string; image: string; created_at: string; mine: boolean;
  cohort: { id: number; name: string } | null;
  department: { id: number; name: string; short: string } | null;
  mentions: { id: number; username: string }[];
  author: PublicUser;
  reactions: Record<string, number>;
  myReaction: string | null;
  comments: Comment[];
};
type Cohort = { id: number; name: string; members: PublicUser[] };

const REACTIONS = [
  { type: "like", label: "Таалагдлаа", icon: ThumbsUp },
  { type: "love", label: "Гоё", icon: Heart },
  { type: "laugh", label: "Инээдтэй", icon: Laugh },
  { type: "idea", label: "Хэрэгтэй", icon: Lightbulb },
];

export default function Feed({ me }: { me: PublicUser }) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api<{ posts: Post[] }>("/api/feed").then((d) => setPosts(d.posts)).catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    if (me.role === "teacher") api<{ cohorts: Cohort[] }>("/api/cohorts").then((d) => setCohorts(d.cohorts)).catch(() => {});
    return () => clearInterval(t);
  }, [load, me.role]);

  return (
    <div className="page">
      <div className="page-inner feed">
        <Composer me={me} cohorts={cohorts} onPosted={load} />
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        {posts === null && !error && <div className="empty">Ачаалж байна…</div>}
        {posts?.length === 0 && (
          <div className="empty">
            Одоогоор нийтлэл алга. Анхны нийтлэлийг та бичээрэй — ангийнхан тань энд харна.
          </div>
        )}
        {posts?.map((p) => <PostCard key={p.id} post={p} me={me} reload={load} />)}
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
  const cohort = cohorts.find((c) => c.id === cohortId);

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
    setBusy(true);
    setError("");
    try {
      await api("/api/feed", "POST", { content, image, cohortId: cohortId || undefined, mentions });
      setContent("");
      setImage("");
      setMentions([]);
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
        <Avatar user={me} size={40} />
        <label htmlFor="post-input" className="sr-only">Нийтлэл бичих</label>
        <textarea id="post-input" className="input" rows={content.length > 90 || content.includes("\n") ? 4 : 2} maxLength={3000}
          placeholder={cohort ? `«${cohort.name}» ангид зарлал бичих…` : "Юу болж байна? Ангийнхантайгаа хуваалцаарай…"}
          value={content} onChange={(e) => setContent(e.target.value)} />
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
        <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()}><ImagePlus size={17} /> Зураг</button>
        {cohorts.length > 0 && (
          <>
            <label htmlFor="post-aud" className="sr-only">Хэнд харагдах</label>
            <select id="post-aud" className="input select-inline" value={cohortId}
              onChange={(e) => { setCohortId(Number(e.target.value)); setMentions([]); }}>
              <option value={0}>Бүх хүнд</option>
              {cohorts.map((c) => <option key={c.id} value={c.id}>Анги: {c.name}</option>)}
            </select>
          </>
        )}
        <button className="btn btn-primary" style={{ marginLeft: "auto" }} disabled={busy || (!content.trim() && !image)}>
          {busy && <span className="spinner" aria-hidden="true" />} Нийтлэх
        </button>
      </div>
    </form>
  );
}

/** `onModerate`: a teacher removing someone else's post (in a department). */
export function PostCard({ post, me, reload, onModerate }: { post: Post; me: PublicUser; reload: () => void; onModerate?: () => void }) {
  const [showComments, setShowComments] = useState(post.comments.length > 0 && post.comments.length <= 2);
  const [comment, setComment] = useState("");
  const [mine, setMine] = useState(post.myReaction);
  const [counts, setCounts] = useState(post.reactions);
  useEffect(() => {
    setMine(post.myReaction);
    setCounts(post.reactions);
  }, [post.myReaction, post.reactions]);

  async function react(type: string) {
    const next = mine === type ? null : type;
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
    if (!window.confirm("Энэ нийтлэлийг устгах уу?")) return;
    await api(`/api/feed/${post.id}`, "DELETE", {}).catch(() => {});
    reload();
  }

  const mentionsMe = post.mentions.some((m) => m.id === me.id);

  return (
    <article className="card post" data-mentioned={mentionsMe}>
      <header className="post-head">
        <Avatar user={post.author} size={40} />
        <div className="post-who">
          <strong>{post.author.username}</strong>
          {post.author.role === "teacher" && <span className="tag">Багш</span>}
          <div className="post-meta">
            {post.author.student_code && <>{post.author.student_code} · </>}
            {timeAgo(post.created_at)}
            {post.cohort && <> · <Megaphone size={13} aria-hidden="true" /> {post.cohort.name}</>}
          </div>
        </div>
        {post.mine ? (
          <button className="icon-btn" onClick={remove} aria-label="Нийтлэл устгах" title="Устгах"><Trash2 size={17} /></button>
        ) : onModerate ? (
          <button className="icon-btn" onClick={onModerate} aria-label="Нийтлэлийг хасах (багш)" title="Хасах (багш)"><Trash2 size={17} /></button>
        ) : null}
      </header>
      {post.department && (
        <Link href={`/community/${post.department.id}`} className="post-place">
          <Building2 size={13} aria-hidden="true" /> {post.department.name}
        </Link>
      )}

      {post.content && <p className="post-body">{post.content}</p>}
      {post.mentions.length > 0 && (
        <p className="post-mentions">
          {post.mentions.map((m) => <span key={m.id} className="mention" data-me={m.id === me.id}>@{m.username}</span>)}
        </p>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {post.image && <img className="post-image" src={post.image} alt="" loading="lazy" />}

      <div className="reactions">
        {REACTIONS.map(({ type, label, icon: Icon }) => (
          <button key={type} className="reaction" aria-pressed={mine === type} onClick={() => react(type)} title={label} aria-label={`${label}${counts[type] ? `, ${counts[type]}` : ""}`}>
            <Icon size={17} /> {counts[type] > 0 && <span>{counts[type]}</span>}
          </button>
        ))}
        <button className="reaction" style={{ marginLeft: "auto" }} onClick={() => setShowComments((s) => !s)} aria-expanded={showComments}>
          <MessageCircle size={17} /> {post.comments.length > 0 ? `${post.comments.length} сэтгэгдэл` : "Сэтгэгдэл"}
        </button>
      </div>

      {showComments && (
        <div className="comments">
          {post.comments.map((c) => (
            <div key={c.id} className="comment">
              <Avatar user={c} size={28} />
              <div>
                <strong>{c.username}</strong> <time>{timeAgo(c.created_at)}</time>
                <p>{c.content}</p>
              </div>
            </div>
          ))}
          <form className="comment-form" onSubmit={sendComment}>
            <label htmlFor={`c-${post.id}`} className="sr-only">Сэтгэгдэл бичих</label>
            <input id={`c-${post.id}`} className="input" placeholder="Сэтгэгдэл бичих…" maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
            <button className="icon-btn" disabled={!comment.trim()} aria-label="Сэтгэгдэл илгээх"><Send size={17} /></button>
          </form>
        </div>
      )}
    </article>
  );
}
