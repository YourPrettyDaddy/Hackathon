"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Bold, Check, FileDown, FilePlus2, FileText, Heading, Italic, List, Plus, Printer, Trash2, Underline } from "lucide-react";
import Loader from "./Loader";
import { api, timeAgo } from "@/lib/client";
import { cleanHtml, newDoc, newSection, TEMPLATES, type Cover, type DocData, type TemplateId } from "@/lib/esha";
import { exportDocx } from "@/lib/esha-docx";

type DocMeta = { id: number; template: string; title: string; updated_at: string };

export default function DocEditor({ author }: { author: { username: string; studentCode: string } }) {
  const [docs, setDocs] = useState<DocMeta[] | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => api<{ docs: DocMeta[] }>("/api/docs").then((d) => setDocs(d.docs)).catch((e) => setError(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  async function create(template: TemplateId) {
    const name = TEMPLATES.find((t) => t.id === template)!.name;
    try {
      const { id } = await api<{ id: number }>("/api/docs", "POST", { template, title: name, data: newDoc(template, author) });
      setOpenId(id);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function remove(d: DocMeta) {
    if (!window.confirm(`«${d.title}» баримтыг устгах уу?`)) return;
    await api("/api/docs", "DELETE", { id: d.id }).catch(() => {});
    load();
  }

  if (openId) return <Editor id={openId} close={() => { setOpenId(null); load(); }} />;

  return (
    <div className="page">
      <div className="page-inner">
        <header className="page-head">
          <h1>Баримт бичиг</h1>
          <p>СЭЗИС-ийн ЭША стандартын дагуу бэлэн загвар дээр шууд бичээд Word файл болгон татаарай. Захын зай, фонт, мөрийн зай, хуудасны дугаар автоматаар тохирно.</p>
        </header>
        {error && <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>{error}</div>}

        <section className="doc-group" aria-labelledby="tpl-h">
          <h2 id="tpl-h">Шинэ баримт</h2>
          <div className="tpl-row">
            {TEMPLATES.map((t) => (
              <button key={t.id} className="tpl" onClick={() => create(t.id)}>
                <span className="tpl-sheet" aria-hidden="true" data-tpl={t.id}><i /><i /><i /><i /></span>
                <span><strong>{t.name}</strong><small>{t.desc}</small></span>
                <FilePlus2 size={18} aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>

        <section className="doc-group" aria-labelledby="mine-h">
          <h2 id="mine-h">Миний баримтууд</h2>
          {docs?.length === 0 && <div className="empty">Баримт алга. Дээрээс загвар сонгоод эхлээрэй.</div>}
          <ul className="doc-list">
            {docs?.map((d) => (
              <li key={d.id}>
                <button className="doc-open" onClick={() => setOpenId(d.id)}>
                  <FileText size={18} aria-hidden="true" />
                  <span><strong>{d.title}</strong><small>{TEMPLATES.find((t) => t.id === d.template)?.name} · {timeAgo(d.updated_at)}</small></span>
                </button>
                <button className="icon-btn" onClick={() => remove(d)} aria-label={`${d.title} устгах`}><Trash2 size={17} /></button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

/** A contentEditable region that React never re-renders while the user is typing in it. */
function Editable({ html, onChange, className, tag: Tag = "div", label, rich = false }: {
  html: string; onChange: (html: string) => void; className?: string; tag?: "div" | "h2" | "span" | "p"; label: string; rich?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && document.activeElement !== el && el.innerHTML !== html) el.innerHTML = html;
  }, [html]);
  return (
    <Tag
      ref={ref as never}
      className={className}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-label={label}
      aria-multiline={rich}
      spellCheck={false}
      onInput={(e) => onChange(rich ? (e.currentTarget as HTMLElement).innerHTML : (e.currentTarget as HTMLElement).innerText.replace(/\n/g, " "))}
      onKeyDown={(e) => !rich && e.key === "Enter" && e.preventDefault()}
      onPaste={(e) => {
        // Paste as plain text so outside formatting can't break the standard.
        e.preventDefault();
        document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
      }}
    />
  );
}

const COVER_FIELDS: [keyof Cover, string][] = [
  ["course", "Хичээлийн нэр, код:"],
  ["group", "Анги, групп:"],
  ["author", "Гүйцэтгэсэн:"],
  ["checkedBy", "Шалгасан:"],
  ["date", "Огноо:"],
];

export function Editor({ id, close }: { id: number; close: () => void }) {
  const [title, setTitle] = useState("");
  const [data, setData] = useState<DocData | null>(null);
  const [saved, setSaved] = useState<"saved" | "saving" | "error">("saved");
  const [exporting, setExporting] = useState(false);
  const latest = useRef<{ title: string; data: DocData } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    api(`/api/docs?id=${id}`).then(({ doc }) => {
      const d = JSON.parse(doc.data) as DocData;
      d.sections = d.sections.map((s) => ({ ...s, html: cleanHtml(s.html) }));
      setTitle(doc.title);
      setData(d);
    }).catch(() => setSaved("error"));
  }, [id]);

  const save = useCallback(async () => {
    if (!latest.current) return;
    try {
      await api("/api/docs", "PUT", { id, ...latest.current });
      setSaved("saved");
    } catch {
      setSaved("error");
    }
  }, [id]);

  /** Apply a change and schedule an autosave. */
  const update = useCallback((nextTitle: string, next: DocData) => {
    setTitle(nextTitle);
    setData(next);
    latest.current = { title: nextTitle, data: next };
    setSaved("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(save, 900);
  }, [save]);

  // Flush a pending save when leaving the editor.
  useEffect(() => () => {
    clearTimeout(timer.current);
    save();
  }, [save]);

  if (!data) return saved === "error" ? <div className="page"><div className="empty">Баримтыг нээж чадсангүй.</div></div> : <Loader page label="Баримтыг нээж байна…" />;

  const setCover = (k: keyof Cover, v: string) => update(title, { ...data, cover: { ...data.cover!, [k]: v } });
  const setSection = (sid: string, patch: Partial<DocData["sections"][number]>) =>
    update(title, { ...data, sections: data.sections.map((s) => (s.id === sid ? { ...s, ...patch } : s)) });
  const move = (i: number, dir: -1 | 1) => {
    const list = [...data.sections];
    [list[i], list[i + dir]] = [list[i + dir], list[i]];
    update(title, { ...data, sections: list });
  };
  const format = (cmd: string, value?: string) => document.execCommand(cmd, false, value);

  async function download() {
    setExporting(true);
    try {
      await exportDocx(title, { cover: data!.cover, sections: data!.sections.map((s) => ({ ...s, html: cleanHtml(s.html) })) });
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="page doc-editor">
      <div className="doc-bar">
        <button className="icon-btn" onClick={close} aria-label="Баримтууд руу буцах"><ArrowLeft size={20} /></button>
        <label htmlFor="doc-title" className="sr-only">Баримтын нэр</label>
        <input id="doc-title" className="doc-title" value={title} maxLength={200} onChange={(e) => update(e.target.value, data)} />
        <span className="doc-saved" role="status">
          {saved === "saved" && <><Check size={14} aria-hidden="true" /> Хадгалагдсан</>}
          {saved === "saving" && "Хадгалж байна…"}
          {saved === "error" && "Хадгалж чадсангүй"}
        </span>
        <div className="doc-tools" role="toolbar" aria-label="Бичвэрийн хэлбэр">
          {/* onMouseDown keeps the text selection while the button is pressed */}
          <button className="icon-btn" onMouseDown={(e) => { e.preventDefault(); format("bold"); }} aria-label="Тод"><Bold size={17} /></button>
          <button className="icon-btn" onMouseDown={(e) => { e.preventDefault(); format("italic"); }} aria-label="Налуу"><Italic size={17} /></button>
          <button className="icon-btn" onMouseDown={(e) => { e.preventDefault(); format("underline"); }} aria-label="Доогуур зураас"><Underline size={17} /></button>
          <button className="icon-btn" onMouseDown={(e) => { e.preventDefault(); format("insertUnorderedList"); }} aria-label="Жагсаалт"><List size={17} /></button>
          <button className="icon-btn" onMouseDown={(e) => { e.preventDefault(); format("formatBlock", "h3"); }} aria-label="Дэд гарчиг"><Heading size={17} /></button>
        </div>
        <button className="btn btn-secondary" onClick={() => window.print()}><Printer size={16} /> Хэвлэх / PDF</button>
        <button className="btn btn-primary" onClick={download} disabled={exporting}>
          {exporting ? <span className="spinner" aria-hidden="true" /> : <FileDown size={16} />} Word татах
        </button>
      </div>

      <div className="sheets">
        {data.cover && (
          <div className="sheet sheet-cover" aria-label="Нүүр хуудас">
            <Editable tag="p" className="cv-univ" label="Сургуулийн нэр" html={data.cover.university} onChange={(v) => setCover("university", v)} />
            <Editable tag="p" className="cv-dept" label="Тэнхим" html={data.cover.department} onChange={(v) => setCover("department", v)} />
            <Editable tag="p" className="cv-type" label="Ажлын төрөл" html={data.cover.workType} onChange={(v) => setCover("workType", v)} />
            <p className="cv-topic"><b>Сэдэв: </b><Editable tag="span" label="Сэдэв" html={data.cover.topic} onChange={(v) => setCover("topic", v)} /></p>
            <div className="cv-fields">
              {COVER_FIELDS.map(([k, label]) => (
                <p key={k}><b>{label} </b><Editable tag="span" label={label} html={data.cover![k]} onChange={(v) => setCover(k, v)} /></p>
              ))}
            </div>
            <Editable tag="p" className="cv-city" label="Хот, он" html={data.cover.city} onChange={(v) => setCover("city", v)} />
          </div>
        )}

        {data.cover && (
          <div className="sheet sheet-toc" aria-label="Агуулга">
            <p className="toc-h">АГУУЛГА</p>
            {data.sections.map((s) => <p key={s.id} className="toc-line"><span>{s.title.toUpperCase()}</span><i aria-hidden="true" /></p>)}
            <p className="toc-note">Хуудасны дугаарыг Word файлыг нээхэд автоматаар бөглөнө.</p>
          </div>
        )}

        <div className="sheet sheet-body">
          {data.sections.map((s, i) => (
            <section key={s.id} className="doc-section" data-kind={s.kind}>
              <div className="sec-tools">
                <button className="icon-btn" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Дээш зөөх"><ArrowUp size={15} /></button>
                <button className="icon-btn" disabled={i === data.sections.length - 1} onClick={() => move(i, 1)} aria-label="Доош зөөх"><ArrowDown size={15} /></button>
                <button className="icon-btn" disabled={data.sections.length === 1}
                  onClick={() => window.confirm(`«${s.title}» бүлгийг устгах уу?`) && update(title, { ...data, sections: data.sections.filter((x) => x.id !== s.id) })}
                  aria-label="Бүлэг устгах"><Trash2 size={15} /></button>
              </div>
              <Editable tag="h2" className="sec-title" label="Бүлгийн гарчиг" html={s.title} onChange={(v) => setSection(s.id, { title: v })} />
              <Editable className="sec-body" label={`${s.title} — бичвэр`} rich html={s.html} onChange={(v) => setSection(s.id, { html: v })} />
            </section>
          ))}
          <button className="btn btn-ghost add-section" onClick={() => {
            // Keep the reference list last.
            const refAt = data.sections.findIndex((x) => x.kind === "refs");
            const list = [...data.sections];
            list.splice(refAt < 0 ? list.length : refAt, 0, newSection());
            update(title, { ...data, sections: list });
          }}><Plus size={16} /> Бүлэг нэмэх</button>
        </div>
      </div>
    </div>
  );
}
