"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Clock, ImagePlus, Lock, MessageSquareText, Newspaper, Pencil, Send, ShieldCheck, Trash2, UserMinus, Users, X } from "lucide-react";
import Avatar from "../Avatar";
import { PostCard, type Post } from "../Feed";
import { api, resizeImage, type PublicUser } from "@/lib/client";
import { NewDepartment } from "./CommunityHome";
import { emblem, ModeChip, type Access, type Department } from "./shared";

type Data = {
  department: Omit<Department, "posts" | "authors" | "last_post"> & { canEdit: boolean; access: Access };
  posters: (PublicUser & { status: "pending" | "approved" })[];
};

/** A department: enter and post. Posts here also show in the main news feed. */
export default function DepartmentView({ id, me }: { id: number; me: PublicUser }) {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);

  const load = useCallback(() => {
    api<Data>(`/api/community/departments/${id}`).then(setData).catch((e) => setError(e.message));
    api<{ posts: Post[] }>(`/api/feed?department=${id}`).then((r) => setPosts(r.posts)).catch(() => {});
  }, [id]);
  useEffect(load, [load]);

  async function act(action: string, extra: Record<string, unknown> = {}, confirm?: string) {
    if (confirm && !window.confirm(confirm)) return;
    setError("");
    await api(`/api/community/departments/${id}`, "POST", { action, ...extra }).then(load).catch((e) => setError(e.message));
  }
  async function remove() {
    if (!data || !window.confirm(`«${data.department.name}»-ийг бүх постын хамт устгах уу?`)) return;
    await api(`/api/community/departments/${id}`, "DELETE").then(() => router.push("/community")).catch((e) => setError(e.message));
  }

  if (!data) {
    return (
      <div className="page"><div className="page-inner community-page">
        <Link href="/community" className="btn btn-ghost small back-link"><ArrowLeft size={16} /> Хамт олон</Link>
        {error ? <div className="alert alert-error" role="alert">{error}</div> : <p className="empty">Ачаалж байна…</p>}
      </div></div>
    );
  }

  const d = data.department;
  const teacher = me.role === "teacher";
  const pending = data.posters.filter((p) => p.status === "pending");
  const approved = data.posters.filter((p) => p.status === "approved");
  const authors = new Set(posts?.map((p) => p.author.id)).size;

  return (
    <div className="page">
      <div className="page-inner community-page">
        <Link href="/community" className="btn btn-ghost small back-link"><ArrowLeft size={16} /> Хамт олон</Link>

        {editing ? (
          <NewDepartment id={d.id} initial={d} onDone={(ok) => (setEditing(false), ok && load())} />
        ) : (
          <header className="dept-hero" style={{ "--hue": d.hue } as React.CSSProperties}>
            <span className="dept-emblem big">{emblem(d)}</span>
            <span className="dept-hero-text">
              <span className="hero-title"><h1>{d.name}</h1><ModeChip mode={d.post_mode} /></span>
              {d.description && <p>{d.description}</p>}
              <span className="dept-stats">
                <span><MessageSquareText size={14} aria-hidden="true" /> {posts?.length ?? 0} пост</span>
                <span><Users size={14} aria-hidden="true" /> {authors} оролцогч</span>
              </span>
            </span>
            {d.canEdit && (
              <span className="dept-hero-actions">
                <button className="icon-btn" onClick={() => setEditing(true)} aria-label="Тэнхим засах" title="Засах"><Pencil size={17} /></button>
                <button className="icon-btn" onClick={remove} aria-label="Тэнхим устгах" title="Устгах"><Trash2 size={17} /></button>
              </span>
            )}
          </header>
        )}
        {error && <div className="alert alert-error" role="alert">{error}</div>}

        {d.access === "post" && <Composer deptId={d.id} me={me} name={d.short || d.name} onPosted={load} />}
        {d.access === "ask" && (
          <div className="card hint-card access-card">
            <Lock size={20} aria-hidden="true" />
            <p>Энэ тэнхимд зөвхөн багш нар болон зөвшөөрөгдсөн хүмүүс пост оруулна. Та уншиж, реакц, сэтгэгдэл үлдээж болно.</p>
            <button className="btn btn-primary small" onClick={() => act("ask")}>Бичих эрх хүсэх</button>
          </div>
        )}
        {d.access === "pending" && (
          <div className="card hint-card access-card">
            <Clock size={20} aria-hidden="true" />
            <p>Бичих эрхийн хүсэлт тань багш нарт очсон. Зөвшөөрөгдмөгц энд пост оруулах боломжтой болно.</p>
            <button className="btn btn-ghost small" onClick={() => act("cancel")}>Цуцлах</button>
          </div>
        )}

        {teacher && d.post_mode === "approved" && (pending.length > 0 || approved.length > 0) && (
          <section className="card requests" aria-labelledby="posters">
            <h2 id="posters"><ShieldCheck size={17} aria-hidden="true" /> Бичих эрх</h2>
            <ul>
              {pending.map((r) => (
                <li key={r.id}>
                  <Avatar user={r} size={34} />
                  <span><strong>{r.username}</strong><small>{r.student_code} · хүсэлт илгээсэн</small></span>
                  <button className="btn btn-primary small" onClick={() => act("approve", { userId: r.id })}><Check size={14} /> Зөвшөөрөх</button>
                  <button className="btn btn-ghost small" onClick={() => act("decline", { userId: r.id })}>Татгалзах</button>
                </li>
              ))}
              {approved.map((r) => (
                <li key={r.id}>
                  <Avatar user={r} size={34} />
                  <span><strong>{r.username}</strong><small>{r.student_code} · бичих эрхтэй</small></span>
                  <button className="icon-btn" title="Эрхийг хасах" aria-label={`${r.username}-ийн бичих эрхийг хасах`}
                    onClick={() => act("revoke", { userId: r.id }, `${r.username}-ийн бичих эрхийг хасах уу?`)}><UserMinus size={16} /></button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="dept-posts" aria-label="Постууд">
          {posts?.length === 0 && (
            <div className="card blank">
              <span className="blank-icon" aria-hidden="true"><Newspaper size={24} /></span>
              <strong>Одоогоор пост алга</strong>
              <p>{d.access === "post" ? "Эхний постыг та оруулаарай!" : "Удахгүй энд мэдээ гарна."}</p>
            </div>
          )}
          {posts?.map((p) => (
            <PostCard key={p.id} post={p} me={me} reload={load}
              onModerate={teacher ? () => act("deletePost", { postId: p.id }, "Энэ постыг хасах уу?") : undefined} />
          ))}
        </section>
      </div>
    </div>
  );
}

/** Text and an optional picture; the post also shows in the main news feed. */
function Composer({ deptId, me, name, onPosted }: { deptId: number; me: PublicUser; name: string; onPosted: () => void }) {
  const [text, setText] = useState("");
  const [image, setImage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) setImage(await resizeImage(f, 1280).catch(() => ""));
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() && !image) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/feed", "POST", { content: text, image: image || undefined, departmentId: deptId });
      setText("");
      setImage("");
      onPosted();
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  return (
    <form className="card board-composer" onSubmit={send}>
      <div className="board-row">
        <Avatar user={me} size={38} />
        <label htmlFor="dept-text" className="sr-only">«{name}»-д пост бичих</label>
        <textarea id="dept-text" className="input" rows={2} maxLength={3000} value={text} onChange={(e) => setText(e.target.value)} placeholder={`«${name}»-д пост бичих…`} />
      </div>
      {image && (
        <div className="attach">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="Хавсаргасан зураг" />
          <button type="button" className="icon-btn" onClick={() => setImage("")} aria-label="Зургийг хасах"><X size={16} /></button>
        </div>
      )}
      <div className="board-composer-foot">
        <button type="button" className="btn btn-ghost small" onClick={() => fileRef.current?.click()}><ImagePlus size={15} /> Зураг</button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />
        <small>«Мэдээ» хэсэгт мөн харагдана</small>
        <button className="btn btn-primary small" disabled={busy || (!text.trim() && !image)}><Send size={14} /> Нийтлэх</button>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  );
}
