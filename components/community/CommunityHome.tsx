"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Building2, Globe, Lock, MessageSquareText, Plus, Search, Users, X } from "lucide-react";
import { api, timeAgo } from "@/lib/client";
import { emblem, HUES, ModeChip, type Department, type PostMode } from "./shared";

export default function CommunityHome({ me }: { me: { id: number; role: string } }) {
  const [data, setData] = useState<{ departments: Department[] } | null>(null);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api<{ departments: Department[] }>("/api/community").then(setData).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const term = q.trim().toLowerCase();
  const departments = (data?.departments ?? []).filter(
    (d) => !term || d.name.toLowerCase().includes(term) || d.short.toLowerCase().includes(term) || d.description.toLowerCase().includes(term),
  );
  const teacher = me.role === "teacher";

  return (
    <div className="page">
      <div className="page-inner community-page">
        <header className="page-head community-head">
          <span>
            <h1>Хамт олон</h1>
            <p>Тэнхимдээ орж пост оруулаарай. Пост тань «Мэдээ» хэсэгт давхар харагдана.</p>
          </span>
          {teacher && !adding && (
            <button className="btn btn-primary" onClick={() => setAdding(true)}><Plus size={16} /> Тэнхим нэмэх</button>
          )}
        </header>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        {adding && <NewDepartment onDone={(ok) => (setAdding(false), ok && load())} />}

        <section aria-labelledby="depts">
          <div className="sec-row">
            <h2 id="depts" className="cm-title"><Building2 size={18} aria-hidden="true" /> Тэнхимүүд {data && <small>{data.departments.length}</small>}</h2>
            <div className="mini-search">
              <Search size={15} aria-hidden="true" />
              <label htmlFor="dept-q" className="sr-only">Тэнхим хайх</label>
              <input id="dept-q" type="search" placeholder="Тэнхим хайх" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
          {data === null && !error && <p className="empty">Ачаалж байна…</p>}
          {data && departments.length === 0 && (
            <div className="card blank">
              <span className="blank-icon" aria-hidden="true"><Building2 size={24} /></span>
              <strong>{term ? `«${q.trim()}» гэх тэнхим олдсонгүй` : "Тэнхим хараахан алга"}</strong>
              {!term && <p>{teacher ? "«Тэнхим нэмэх» товчоор эхний тэнхимийг үүсгээрэй." : "Багш нар тэнхимүүдийг удахгүй нэмнэ."}</p>}
            </div>
          )}
          <div className="dept-grid">
            {departments.map((d) => (
              <Link key={d.id} href={`/community/${d.id}`} className="dept-card" style={{ "--hue": d.hue } as React.CSSProperties}>
                <span className="dept-banner"><span className="dept-emblem">{emblem(d)}</span></span>
                <span className="dept-body">
                  <span className="dept-title"><strong>{d.name}</strong><ModeChip mode={d.post_mode} /></span>
                  {d.description && <span className="dept-desc">{d.description}</span>}
                  <span className="dept-stats">
                    <span><MessageSquareText size={13} aria-hidden="true" /> {d.posts} пост</span>
                    <span><Users size={13} aria-hidden="true" /> {d.authors} оролцогч</span>
                    {d.last_post && <span>Сүүлд: {timeAgo(d.last_post)}</span>}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

/** Teacher form for a new department; also used to edit one. */
export function NewDepartment({ onDone, initial, id }: { onDone: (ok: boolean) => void; initial?: Partial<Department>; id?: number }) {
  const [f, setF] = useState({ name: initial?.name ?? "", short: initial?.short ?? "", description: initial?.description ?? "", hue: initial?.hue ?? HUES[0], post_mode: initial?.post_mode ?? ("open" as PostMode) });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api(id ? `/api/community/departments/${id}` : "/api/community", id ? "PATCH" : "POST", f);
      onDone(true);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="card dept-form" onSubmit={save}>
      <div className="dept-form-head">
        <h2>{id ? "Тэнхим засах" : "Шинэ тэнхим"}</h2>
        <button type="button" className="icon-btn" onClick={() => onDone(false)} aria-label="Хаах"><X size={18} /></button>
      </div>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <div className="dept-form-grid">
        <div className="field">
          <label className="label" htmlFor="d-name">Тэнхимийн нэр</label>
          <input id="d-name" className="input" required maxLength={80} placeholder="Мэдээллийн технологийн тэнхим" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus />
        </div>
        <div className="field">
          <label className="label" htmlFor="d-short">Товч нэр</label>
          <input id="d-short" className="input" maxLength={12} placeholder="МТ" value={f.short} onChange={(e) => setF({ ...f, short: e.target.value })} />
        </div>
      </div>
      <div className="field">
        <label className="label" htmlFor="d-desc">Тайлбар</label>
        <textarea id="d-desc" className="input" rows={2} maxLength={400} placeholder="Ямар мэргэжлийн хөтөлбөрүүд багтдаг вэ?" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      </div>
      <div className="field">
        <span className="label" id="d-hue">Өнгө</span>
        <div className="hue-row" role="radiogroup" aria-labelledby="d-hue">
          {HUES.map((h) => (
            <button key={h} type="button" role="radio" aria-checked={f.hue === h} aria-label={`Өнгө ${h}`} className="hue-swatch" style={{ "--hue": h } as React.CSSProperties} onClick={() => setF({ ...f, hue: h })} />
          ))}
        </div>
      </div>
      <fieldset className="mode-pick">
        <legend className="label">Хэн пост оруулах вэ?</legend>
        <label data-on={f.post_mode === "open"}>
          <input type="radio" name="mode" checked={f.post_mode === "open"} onChange={() => setF({ ...f, post_mode: "open" })} />
          <Globe size={18} aria-hidden="true" />
          <span><strong>Бүгд</strong><small>Хүн бүр шууд пост оруулна.</small></span>
        </label>
        <label data-on={f.post_mode === "approved"}>
          <input type="radio" name="mode" checked={f.post_mode === "approved"} onChange={() => setF({ ...f, post_mode: "approved" })} />
          <Lock size={18} aria-hidden="true" />
          <span><strong>Багш ба зөвшөөрөгдсөн хүмүүс</strong><small>Оюутан бичих эрх хүсэж, багш зөвшөөрнө.</small></span>
        </label>
      </fieldset>
      <div className="dept-form-actions">
        <button type="button" className="btn btn-ghost" onClick={() => onDone(false)}>Болих</button>
        <button className="btn btn-primary" disabled={busy || !f.name.trim()}>{id ? "Хадгалах" : "Тэнхим үүсгэх"}</button>
      </div>
    </form>
  );
}
