"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Code2, Eye, Info, Play, Save, Trash2 } from "lucide-react";
import Sandbox from "./Sandbox";
import { TEMPLATES } from "./templates";
import { api } from "@/lib/client";
import { useSuccessToast } from "@/lib/toast";

const HUES = [222, 280, 340, 12, 28, 152, 187];
const MAX_CODE = 200_000;

type Form = { title: string; description: string; hue: number; code: string; published: boolean };

export default function GameEditor({ id }: { id: number | null }) {
  const router = useRouter();
  const [form, setForm] = useState<Form | null>(id ? null : fromTemplate(TEMPLATES[0]));
  const [shown, setShown] = useState(form?.code ?? ""); // the code the preview is running
  const [run, setRun] = useState(0);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  useSuccessToast(status, () => setStatus(null));
  const [saving, setSaving] = useState(false);
  const [testScore, setTestScore] = useState<number | null>(null);
  const [view, setView] = useState<"code" | "preview">("code"); // for narrow screens
  const codeRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!id) return;
    api<{ game: Omit<Form, "published"> & { published: number; user_id: number } }>(`/api/games/community/${id}`)
      .then(({ game }) => {
        const f = { title: game.title, description: game.description, hue: game.hue, code: game.code, published: !!game.published };
        setForm(f);
        setShown(f.code);
      })
      .catch((e) => setStatus({ ok: false, text: e.message }));
  }, [id]);

  if (!form) {
    return (
      <div className="page"><div className="page-inner">{status ? <p className="alert alert-error">{status.text}</p> : <p className="empty">Ачаалж байна…</p>}</div></div>
    );
  }

  const set = (patch: Partial<Form>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const runNow = () => {
    setShown(form.code);
    setRun((n) => n + 1);
    setTestScore(null);
    setView("preview");
  };

  function loadTemplate(tid: string) {
    const t = TEMPLATES.find((x) => x.id === tid);
    if (!t || !window.confirm("Одоогийн кодыг жишээгээр солих уу?")) return;
    set({ code: t.code, ...(form!.title ? {} : { title: t.title, description: t.description, hue: t.hue }) });
    setShown(t.code);
    setRun((n) => n + 1);
  }

  // Tab inserts two spaces instead of leaving the editor.
  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      runNow();
      return;
    }
    if (e.key !== "Tab" || e.shiftKey) return;
    e.preventDefault();
    const el = e.currentTarget;
    const { selectionStart: a, selectionEnd: b } = el;
    set({ code: form!.code.slice(0, a) + "  " + form!.code.slice(b) });
    requestAnimationFrame(() => el.setSelectionRange(a + 2, a + 2));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      if (id) {
        await api(`/api/games/community/${id}`, "PATCH", form);
        setStatus({ ok: true, text: form!.published ? "Хадгалагдлаа. Тоглоом тань нийтлэгдсэн байна." : "Ноорог хадгалагдлаа." });
      } else {
        const r = await api<{ id: number }>("/api/games/community", "POST", form);
        router.replace(`/games/make?id=${r.id}`);
        setStatus({ ok: true, text: form!.published ? "Тоглоом тань нийтлэгдлээ!" : "Ноорог хадгалагдлаа." });
      }
    } catch (err) {
      setStatus({ ok: false, text: (err as Error).message });
    }
    setSaving(false);
  }

  async function remove() {
    if (!id || !window.confirm("Энэ тоглоомыг устгах уу? Оноонууд нь мөн устна.")) return;
    await api(`/api/games/community/${id}`, "DELETE").catch(() => {});
    router.push("/games");
  }

  return (
    <div className="page">
      <form className="page-inner editor-page" onSubmit={save}>
        <header className="game-top">
          <Link href="/games" className="btn btn-ghost small"><ArrowLeft size={16} /> Тоглоом</Link>
          <span className="game-title"><h1>{id ? "Тоглоом засах" : "Тоглоом хийх"}</h1></span>
          {id && form.published && <Link className="btn btn-ghost small" href={`/games?play=u${id}`}><Eye size={15} /> Нээх</Link>}
          <button className="btn btn-primary" disabled={saving}><Save size={16} /> {saving ? "Хадгалж байна…" : "Хадгалах"}</button>
        </header>
        {status && !status.ok && <div className={`alert ${status.ok ? "alert-success" : "alert-error"}`} role={status.ok ? "status" : "alert"}>{status.text}</div>}

        <section className="card editor-meta">
          <div className="field">
            <label className="label" htmlFor="g-title">Нэр</label>
            <input id="g-title" className="input" maxLength={60} required value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="Миний гайхалтай тоглоом" />
          </div>
          <div className="field">
            <label className="label" htmlFor="g-desc">Тайлбар</label>
            <input id="g-desc" className="input" maxLength={240} value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="Яаж тоглох вэ? Нэг өгүүлбэрээр." />
          </div>
          <div className="field">
            <span className="label" id="g-hue">Өнгө</span>
            <div className="hue-row" role="radiogroup" aria-labelledby="g-hue">
              {HUES.map((h) => (
                <button key={h} type="button" role="radio" aria-checked={form.hue === h} aria-label={`Өнгө ${h}`} className="hue-swatch"
                  style={{ "--hue": h } as React.CSSProperties} onClick={() => set({ hue: h })} />
              ))}
            </div>
          </div>
          <label className="publish-toggle">
            <input type="checkbox" checked={form.published} onChange={(e) => set({ published: e.target.checked })} />
            <span><strong>Нийтлэх</strong><small>Бусад хүн тоглож, оноогоо хадгална. Тэмдэглээгүй бол зөвхөн та харна.</small></span>
          </label>
        </section>

        <div className="editor-tabs tabs mobile-only" role="tablist">
          <button type="button" role="tab" aria-selected={view === "code"} onClick={() => setView("code")}><Code2 size={15} /> Код</button>
          <button type="button" role="tab" aria-selected={view === "preview"} onClick={() => setView("preview")}><Eye size={15} /> Үзэх</button>
        </div>

        <div className="editor-split" data-view={view}>
          <section className="card editor-code">
            <div className="editor-bar">
              <strong>index.html</strong>
              <span className="editor-count" data-over={form.code.length > MAX_CODE}>{fmt(form.code.length)} / {fmt(MAX_CODE)}</span>
              <select className="input small" value="" onChange={(e) => loadTemplate(e.target.value)} aria-label="Жишээ код ачаалах">
                <option value="">Жишээ ачаалах…</option>
                {TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <button type="button" className="btn btn-soft small" onClick={runNow} title="Ctrl+Enter"><Play size={14} /> Ажиллуулах</button>
            </div>
            <label htmlFor="g-code" className="sr-only">HTML код</label>
            <textarea id="g-code" ref={codeRef} className="code-area" spellCheck={false} autoCapitalize="off" autoCorrect="off"
              value={form.code} onChange={(e) => set({ code: e.target.value })} onKeyDown={onKeyDown} />
          </section>

          <section className="card editor-preview">
            <div className="editor-bar">
              <strong>Урьдчилан харах</strong>
              {testScore != null && <span className="test-score">ufe.score → {testScore}</span>}
            </div>
            <div className="sandbox-wrap" style={{ "--hue": form.hue } as React.CSSProperties}>
              <Sandbox code={shown} runKey={run} title="Урьдчилан харах" onScore={setTestScore} />
            </div>
          </section>
        </div>

        <aside className="card editor-help">
          <h2><Info size={16} aria-hidden="true" /> Тоглоом хэрхэн хийх вэ</h2>
          <ul>
            <li>Тоглоом бүхэлдээ <strong>нэг HTML файл</strong>: HTML, <code>&lt;style&gt;</code>, <code>&lt;script&gt;</code> нэг дор.</li>
            <li>Тоглоом дуусахад <code>ufe.score(оноо)</code> гэж дуудвал оноо хадгалагдаж, шилдэг тоглогчдын жагсаалтад орно. Их оноо — сайн.</li>
            <li>Аюулгүй байдлын үүднээс тоглоом <strong>интернэтэд хандахгүй</strong>: гаднах зураг, фонт, сан (library) ачаалагдахгүй. Зургийг <code>data:</code> URL, эсвэл <code>&lt;canvas&gt;</code>, emoji, CSS-ээр зур.</li>
            <li><kbd>Ctrl</kbd>+<kbd>Enter</kbd> дарж кодоо шууд ажиллуулна. Урьдчилан харахад оноо хадгалагдахгүй.</li>
            <li>Бусдын бүтээлийг зөвшөөрөлгүй хуулахгүй, хүнд хор хүргэх агуулга оруулахгүй. Багш журам зөрчсөн тоглоомыг устгана.</li>
          </ul>
        </aside>

        {id && (
          <button type="button" className="btn btn-danger editor-delete" onClick={remove}><Trash2 size={15} /> Тоглоомыг устгах</button>
        )}
      </form>
    </div>
  );
}

function fromTemplate(t: (typeof TEMPLATES)[number]): Form {
  return { title: t.title, description: t.description, hue: t.hue, code: t.code, published: false };
}

/** 12 345 — the same on the server and in every browser locale. */
const fmt = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
