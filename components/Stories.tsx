"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, ImagePlus, Plus, Trash2, Type, X } from "lucide-react";
import Avatar from "./Avatar";
import ProfileLink from "./ProfileLink";
import { api, resizeImage, timeAgo, type PublicUser } from "@/lib/client";

type Story = { id: number; user_id: number; image: string; text: string; bg: string; created_at: string; seen: boolean };
type Group = { user: PublicUser; stories: Story[]; allSeen: boolean };

const BGS = ["violet", "blue", "green", "orange", "pink", "dark"] as const;
const STORY_MS = 5000;

/** The row of story circles at the top of the feed. */
export default function StoriesBar({ me }: { me: PublicUser }) {
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [open, setOpen] = useState<number | null>(null); // index into groups
  const [composing, setComposing] = useState(false);

  const load = useCallback(() => {
    api<{ groups: Group[] }>("/api/stories").then((d) => setGroups(d.groups)).catch(() => setGroups([]));
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  const mineIdx = groups?.findIndex((g) => g.user.id === me.id) ?? -1;
  const others = (groups ?? []).map((g, i) => ({ g, i })).filter(({ g }) => g.user.id !== me.id);

  return (
    <section className="stories" aria-label="Story">
      <div className="stories-row">
        <div className="story-chip">
          <button className="story-ring" data-state={mineIdx >= 0 ? "mine" : "none"}
            onClick={() => (mineIdx >= 0 ? setOpen(mineIdx) : setComposing(true))}
            aria-label={mineIdx >= 0 ? "Миний story-г үзэх" : "Story нэмэх"}>
            <Avatar user={me} size={56} />
          </button>
          <button className="story-add" onClick={() => setComposing(true)} aria-label="Story нэмэх" title="Story нэмэх"><Plus size={14} /></button>
          <span>Таны story</span>
        </div>
        {others.map(({ g, i }) => (
          <div key={g.user.id} className="story-chip">
            <button className="story-ring" data-state={g.allSeen ? "seen" : "new"} onClick={() => setOpen(i)} aria-label={`${g.user.username}-ийн story`}>
              <Avatar user={g.user} size={56} />
            </button>
            <span>{g.user.username}</span>
          </div>
        ))}
        {groups && others.length === 0 && <p className="stories-empty">Одоогоор story алга. Эхнийх нь болоорой!</p>}
      </div>

      {open !== null && groups?.[open] && (
        <StoryViewer groups={groups} start={open} me={me} close={() => { setOpen(null); load(); }} />
      )}
      {composing && <StoryComposer close={() => setComposing(false)} onPosted={() => { setComposing(false); load(); }} />}
    </section>
  );
}

function StoryViewer({ groups, start, me, close }: { groups: Group[]; start: number; me: PublicUser; close: () => void }) {
  const [gi, setGi] = useState(start);
  const [si, setSi] = useState(() => Math.max(0, groups[start].stories.findIndex((s) => !s.seen)));
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [viewers, setViewers] = useState<(PublicUser & { viewed_at: string })[] | null>(null);
  const [deleted, setDeleted] = useState<Set<number>>(new Set());
  // Tap the left third to go back, anywhere else to go forward; hold to pause.
  const held = useRef(0);

  const group = groups[gi];
  const stories = group.stories.filter((s) => !deleted.has(s.id));
  const story = stories[Math.min(si, stories.length - 1)];
  const mine = group.user.id === me.id;

  const next = useCallback(() => {
    setProgress(0);
    setViewers(null);
    if (si + 1 < stories.length) setSi(si + 1);
    else if (gi + 1 < groups.length) { setGi(gi + 1); setSi(0); }
    else close();
  }, [si, gi, stories.length, groups.length, close]);
  const prev = useCallback(() => {
    setProgress(0);
    setViewers(null);
    if (si > 0) setSi(si - 1);
    else if (gi > 0) { setGi(gi - 1); setSi(0); }
  }, [si, gi]);

  // Mark seen once shown.
  useEffect(() => {
    if (story && !mine) api(`/api/stories/${story.id}`, "POST").catch(() => {});
  }, [story, mine]);

  // Timer: advance after STORY_MS unless paused (holding, or the viewers list is open).
  useEffect(() => {
    if (!story || paused || viewers) return;
    let last = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      setProgress((p) => {
        const n = p + (t - last) / STORY_MS;
        last = t;
        if (n >= 1) { queueMicrotask(next); return 1; }
        return n;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [story, paused, viewers, next]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close, next, prev]);

  useEffect(() => {
    if (!stories.length) close();
  }, [stories.length, close]);
  if (!story) return null;

  async function remove() {
    await api(`/api/stories/${story.id}`, "DELETE").catch(() => {});
    setDeleted((d) => new Set(d).add(story.id));
    setProgress(0);
    setViewers(null);
  }
  async function showViewers() {
    const d = await api<{ viewers: (PublicUser & { viewed_at: string })[] }>(`/api/stories/${story.id}`).catch(() => ({ viewers: [] }));
    setViewers(d.viewers);
  }

  return (
    <div className="story-viewer" role="dialog" aria-modal="true" aria-label={`${group.user.username}-ийн story`}>
      <div className="story-stage" data-bg={story.image ? undefined : story.bg}
        onPointerDown={() => { held.current = Date.now(); setPaused(true); }}
        onPointerUp={(e) => {
          setPaused(false);
          if (Date.now() - held.current > 250) return; // it was a hold, not a tap
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
          if (e.clientX - r.left < r.width / 3) prev(); else next();
        }}
        onPointerLeave={() => setPaused(false)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {story.image && <img src={story.image} alt="" draggable={false} />}
        {story.text && <p className={story.image ? "story-caption" : "story-text"}>{story.text}</p>}
      </div>

      <div className="story-top">
        <div className="story-bars">
          {stories.map((s, i) => (
            <span key={s.id}><i style={{ transform: `scaleX(${i < si ? 1 : i === si ? progress : 0})` }} /></span>
          ))}
        </div>
        <div className="story-who">
          <ProfileLink id={group.user.id}><Avatar user={group.user} size={34} /></ProfileLink>
          <ProfileLink id={group.user.id}><strong>{group.user.username}</strong></ProfileLink>
          <small>{timeAgo(story.created_at)}</small>
          <button className="story-icon" onClick={close} aria-label="Хаах"><X size={22} /></button>
        </div>
      </div>

      <button className="story-nav prev" onClick={prev} aria-label="Өмнөх" disabled={gi === 0 && si === 0}><ChevronLeft size={26} /></button>
      <button className="story-nav next" onClick={next} aria-label="Дараах"><ChevronRight size={26} /></button>

      {mine && (
        <div className="story-own">
          <button onClick={showViewers}><Eye size={18} /> Үзсэн</button>
          <button onClick={remove}><Trash2 size={18} /> Устгах</button>
        </div>
      )}
      {viewers && (
        <div className="story-viewers" role="dialog" aria-label="Үзсэн хүмүүс">
          <header><strong>Үзсэн ({viewers.length})</strong><button className="story-icon dark" onClick={() => setViewers(null)} aria-label="Хаах"><X size={18} /></button></header>
          {viewers.length === 0 ? <p className="empty">Одоохондоо хэн ч үзээгүй.</p> : viewers.map((v) => (
            <div key={v.id} className="m-item static">
              <Avatar user={v} size={36} />
              <span className="m-item-text"><strong>{v.username}</strong><small>{timeAgo(v.viewed_at)}</small></span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function StoryComposer({ close, onPosted }: { close: () => void; onPosted: () => void }) {
  const [mode, setMode] = useState<"photo" | "text">("photo");
  const [image, setImage] = useState("");
  const [text, setText] = useState("");
  const [bg, setBg] = useState<(typeof BGS)[number]>("violet");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setError("");
    try {
      setImage(await resizeImage(f, 1080, 0.8));
      setMode("photo");
    } catch {
      setError("Зургийг уншиж чадсангүй.");
    }
  }
  async function post() {
    setBusy(true);
    setError("");
    try {
      await api("/api/stories", "POST", mode === "photo" ? { image, text } : { text, bg });
      onPosted();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const ready = mode === "photo" ? !!image : !!text.trim();

  return (
    <div className="dialog-scrim" onClick={close}>
      <div className="dialog story-compose" role="dialog" aria-modal="true" aria-labelledby="sc-h" onClick={(e) => e.stopPropagation()}>
        <h2 id="sc-h">Story нэмэх</h2>
        <div className="segmented" role="radiogroup" aria-label="Story-н төрөл">
          <label data-checked={mode === "photo"}><input type="radio" checked={mode === "photo"} onChange={() => setMode("photo")} /><ImagePlus size={15} /> Зураг</label>
          <label data-checked={mode === "text"}><input type="radio" checked={mode === "text"} onChange={() => setMode("text")} /><Type size={15} /> Текст</label>
        </div>

        <div className="story-preview" data-bg={mode === "text" ? bg : undefined}>
          {mode === "photo" ? (
            image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt="Сонгосон зураг" />
            ) : (
              <button type="button" className="story-pick" onClick={() => fileRef.current?.click()}><ImagePlus size={28} /> Зураг сонгох</button>
            )
          ) : (
            <p className="story-text">{text || "Юу бодож байна?"}</p>
          )}
          {mode === "photo" && image && text && <p className="story-caption">{text}</p>}
        </div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />

        {mode === "text" && (
          <div className="story-bgs" role="radiogroup" aria-label="Дэвсгэр өнгө">
            {BGS.map((b) => (
              <button key={b} type="button" data-bg={b} role="radio" aria-checked={bg === b} aria-label={b} onClick={() => setBg(b)} />
            ))}
          </div>
        )}
        <label className="sr-only" htmlFor="story-text">{mode === "photo" ? "Тайлбар" : "Текст"}</label>
        <textarea id="story-text" className="input" rows={2} maxLength={300} value={text} onChange={(e) => setText(e.target.value)}
          placeholder={mode === "photo" ? "Тайлбар (заавал биш)" : "Story-гоо бичээрэй…"} />
        {mode === "photo" && image && <button type="button" className="btn btn-ghost small" onClick={() => fileRef.current?.click()}>Өөр зураг</button>}
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <p className="help">24 цагийн дараа автоматаар устна. UFE Hub-ийн бүх хэрэглэгч харна.</p>
        <div className="form-actions">
          <button className="btn btn-secondary" onClick={close}>Болих</button>
          <button className="btn btn-primary" onClick={post} disabled={!ready || busy}>
            {busy && <span className="spinner" aria-hidden="true" />} Нийтлэх
          </button>
        </div>
      </div>
    </div>
  );
}
