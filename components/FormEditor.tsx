"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bold, Check, FileDown, Info, Italic, Printer, Redo2, RotateCcw, Scale, Underline, Undo2 } from "lucide-react";
import { api } from "@/lib/client";
import { FORM_PAGE_CSS, getTemplate, renderForm, requiredFields, type DocTemplate, type FieldDef, type Student } from "@/lib/forms";
import { exportFormDocx, printForm } from "@/lib/form-docx";

type FormData = { values: Record<string, string>; customHtml?: string | null };
type Loaded = { doc: { id: number; template: string; title: string; data: string; updated_at: string }; student: Student };

export default function FormEditor({ id, close }: { id: number; close: () => void }) {
  const [tpl, setTpl] = useState<DocTemplate | null>(null);
  const [title, setTitle] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [customHtml, setCustomHtml] = useState<string | null>(null);
  const [auto, setAuto] = useState<Set<string>>(new Set());
  const [save, setSave] = useState<"" | "saving" | "saved" | "error">("");
  const [error, setError] = useState("");
  const [showMissing, setShowMissing] = useState(false);
  const loaded = useRef(false);
  const pageRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    api<Loaded>(`/api/docs?id=${id}`)
      .then(({ doc, student }) => {
        const t = getTemplate(doc.template);
        if (!t || t.kind !== "form") throw new Error("Энэ баримт өргөдлийн загвар биш байна.");
        const data = JSON.parse(doc.data || "{}") as FormData;
        setTpl(t);
        setTitle(doc.title);
        setValues(data.values ?? {});
        setCustomHtml(data.customHtml ?? null);
        setAuto(new Set(t.fields.filter((f) => f.source && student[f.source] && data.values?.[f.key] === student[f.source]).map((f) => f.key)));
        loaded.current = true;
      })
      .catch((e) => setError(e.message));
  }, [id]);

  // Autosave 1.2s after the last change, one request at a time.
  const saving = useRef(false);
  const pending = useRef(false);
  const persist = useCallback(async () => {
    if (saving.current) { pending.current = true; return; }
    saving.current = true;
    setSave("saving");
    try {
      await api("/api/docs", "PUT", { id, title, data: { values, customHtml } satisfies FormData });
      setSave("saved");
    } catch {
      setSave("error");
    } finally {
      saving.current = false;
      if (pending.current) { pending.current = false; persist(); }
    }
  }, [id, title, values, customHtml]);
  useEffect(() => {
    if (!loaded.current) return;
    const t = setTimeout(persist, 1200);
    return () => clearTimeout(t);
  }, [persist]);

  // Fit the A4 page to the preview column.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setZoom(Math.min(1, (el.clientWidth - 24) / 794)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [tpl]);

  const html = useMemo(() => (tpl ? customHtml ?? renderForm(tpl, values) : ""), [tpl, values, customHtml]);
  // Keep the editable page in sync unless the student is typing in it.
  useEffect(() => {
    const el = pageRef.current;
    if (el && document.activeElement !== el && el.innerHTML !== html) el.innerHTML = html;
  }, [html]);

  if (error) return (
    <div className="page"><div className="page-inner">
      <button className="btn btn-ghost" onClick={close}><ArrowLeft size={16} /> Буцах</button>
      <div className="alert alert-error" role="alert" style={{ marginTop: 16 }}>{error}</div>
    </div></div>
  );
  if (!tpl) return <div className="page"><div className="page-inner"><p className="cal-none">Уншиж байна…</p></div></div>;

  const req = requiredFields(tpl);
  const filled = req.filter((f) => (values[f.key] ?? "").trim()).length;
  const missing = req.filter((f) => !(values[f.key] ?? "").trim());
  const groups = [...new Set(tpl.fields.map((f) => f.group ?? ""))];

  function set(k: string, v: string) {
    setValues((o) => ({ ...o, [k]: v }));
    setAuto((a) => { const n = new Set(a); n.delete(k); return n; });
  }
  function exec(cmd: string) {
    pageRef.current?.focus();
    document.execCommand(cmd);
  }
  function guardMissing() {
    if (!missing.length) return true;
    setShowMissing(true);
    const first = document.querySelector<HTMLElement>(`[data-field="${missing[0].key}"]`);
    first?.scrollIntoView({ block: "center", behavior: "smooth" });
    first?.focus();
    return window.confirm(`${missing.length} шаардлагатай талбар хоосон байна (${missing.map((m) => m.label).join(", ")}). Хоосон зайтайгаар нь татах уу?`);
  }

  return (
    <div className="page">
      <div className="page-inner fe">
        <div className="fe-top">
          <button className="btn btn-ghost" onClick={() => { persist(); close(); }}><ArrowLeft size={16} /> Баримт бичиг</button>
          <span className="fe-save" aria-live="polite">
            {save === "saving" && "Хадгалж байна…"}
            {save === "saved" && <><Check size={14} /> Хадгалсан</>}
            {save === "error" && <span className="fe-err">Хадгалж чадсангүй</span>}
          </span>
        </div>

        <div className="fe-grid">
          <section className="card fe-form" aria-label="Талбарууд">
            <label className="field">
              <span>Баримтын нэр</span>
              <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <div className="fe-progress" role="status">
              <span>Бөглөсөн <strong>{filled} / {req.length}</strong></span>
              <span className="fe-bar" aria-hidden="true"><i style={{ width: `${req.length ? (filled / req.length) * 100 : 100}%` }} /></span>
            </div>

            <div className="fe-note"><Info size={15} aria-hidden="true" /><span>Энэ нь стандарт өргөдлийн хэлбэрийн <strong>загвар</strong> — СЭЗИС-ийн албан ёсны маягт биш. Хүлээн авах алба тусгай маягт шаардвал тэрийг ашиглаарай.</span></div>

            {groups.map((g) => (
              <fieldset key={g} className="fe-group">
                {g && <legend>{g}</legend>}
                {tpl.fields.filter((f) => (f.group ?? "") === g).map((f) => (
                  <Field key={f.key} f={f} value={values[f.key] ?? ""} auto={auto.has(f.key)} invalid={showMissing && missing.some((m) => m.key === f.key)} onChange={(v) => set(f.key, v)} />
                ))}
              </fieldset>
            ))}

            <div className="fe-refs">
              <Scale size={15} aria-hidden="true" />
              <span>Холбогдох журам:</span>
              {tpl.lawRefs.map((r) => r.slug
                ? <Link key={r.label} href={`/handbook/${r.slug}`} target="_blank">{r.label}</Link>
                : <span key={r.label}>{r.label}</span>)}
            </div>
          </section>

          <section className="fe-preview" aria-label="Хуудасны урьдчилсан харагдац">
            <div className="fe-toolbar" role="toolbar" aria-label="Хэлбэржүүлэлт">
              <button className="icon-btn" onClick={() => exec("undo")} aria-label="Буцаах"><Undo2 size={16} /></button>
              <button className="icon-btn" onClick={() => exec("redo")} aria-label="Дахин хийх"><Redo2 size={16} /></button>
              <span className="fe-sep" />
              <button className="icon-btn" onClick={() => exec("bold")} aria-label="Тод"><Bold size={16} /></button>
              <button className="icon-btn" onClick={() => exec("italic")} aria-label="Налуу"><Italic size={16} /></button>
              <button className="icon-btn" onClick={() => exec("underline")} aria-label="Доогуур зураас"><Underline size={16} /></button>
              <span className="fe-spacer" />
              <button className="btn btn-secondary" onClick={() => { if (guardMissing()) printForm(title, html); }}><Printer size={16} /> Хэвлэх / PDF</button>
              <button className="btn btn-primary" onClick={() => { if (guardMissing()) exportFormDocx(title, html).catch((e) => setError(e.message)); }}><FileDown size={16} /> Word татах</button>
            </div>
            {customHtml !== null && (
              <div className="fe-custom">
                Хуудсыг гараар зассан тул зүүн талын талбарын өөрчлөлт хуудсанд орохгүй.
                <button className="btn btn-ghost small" onClick={() => setCustomHtml(null)}><RotateCcw size={14} /> Загвараас сэргээх</button>
              </div>
            )}
            <style>{FORM_PAGE_CSS}</style>
            <div className="fe-paper" ref={wrapRef}>
              <div className="a4" style={{ zoom }} ref={pageRef} contentEditable suppressContentEditableWarning
                role="textbox" aria-multiline="true" aria-label="Баримтын хуудас — шууд засаж болно"
                onInput={(e) => setCustomHtml((e.target as HTMLDivElement).innerHTML)} />
            </div>
            <p className="fe-tip">Шар өнгөтэй хэсэг = бөглөөгүй талбар. Хуудас дээр шууд бичиж засаж болно.</p>
          </section>
        </div>
      </div>
    </div>
  );
}

function Field({ f, value, auto, invalid, onChange }: { f: FieldDef; value: string; auto: boolean; invalid: boolean; onChange: (v: string) => void }) {
  const idAttr = `f-${f.key}`;
  const common = { id: idAttr, className: "input", "data-field": f.key, "aria-invalid": invalid || undefined, placeholder: f.placeholder };
  return (
    <div className="field fe-field">
      <label htmlFor={idAttr}>
        {f.label}{f.required === false ? <span className="fe-opt"> (заавал биш)</span> : null}
        {auto && <span className="fe-auto" title="Таны профайл / infosys-ээс автоматаар бөглөгдсөн">авто</span>}
      </label>
      {f.type === "textarea" ? (
        <textarea {...common} rows={4} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : f.type === "select" ? (
        <select {...common} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Сонгох…</option>
          {f.options?.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : (
        <input {...common} type={f.type === "date" ? "date" : "text"} value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}
