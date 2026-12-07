"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, BookOpen, Folder, FolderOpen, Newspaper, Pin, PinOff, Search, Trash2, FileText, Files } from "lucide-react";
import { api, timeAgo, ymd } from "@/lib/client";
import { CATEGORIES, FOLDERS, getTemplate, prefill, TEMPLATES, type Category, type DocTemplate, type Student } from "@/lib/forms";
import { newDoc, type TemplateId } from "@/lib/esha";
import { Editor as EshaEditor } from "./DocEditor";
import FormEditor from "./FormEditor";
import NewsList from "./NewsList";

type DocMeta = { id: number; template: string; title: string; updated_at: string };
type Catalog = { usage: Record<string, number>; pins: string[]; student: Student };
type View = "catalog" | "mine" | "news";
type Tab = Category | "all" | "popular";

const POPULAR_LIMIT = 4;
const catLabel = (c: Category) => CATEGORIES.find((x) => x.id === c)?.label ?? c;

/** Weighted search like Timely's catalog: title 4, folder/category 2, description and law refs 1. */
function rank(t: DocTemplate, q: string) {
  const s = q.toLocaleLowerCase("mn");
  const has = (x: string) => x.toLocaleLowerCase("mn").includes(s);
  return (has(t.title) ? 4 : 0) + (has(t.folder) ? 2 : 0) + (has(catLabel(t.category)) ? 2 : 0) + (has(t.description) ? 1 : 0) + (t.lawRefs.some((r) => has(r.label)) ? 1 : 0);
}

function Highlight({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  const i = text.toLocaleLowerCase("mn").indexOf(q.toLocaleLowerCase("mn"));
  if (i < 0) return <>{text}</>;
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>;
}

export default function DocumentCenter({ author }: { author: { username: string; studentCode: string } }) {
  const [view, setView] = useState<View>("catalog");
  const [tab, setTab] = useState<Tab>("all");
  const [folder, setFolder] = useState("");
  const [q, setQ] = useState("");
  const [suggest, setSuggest] = useState(false);
  const [active, setActive] = useState(0);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [docs, setDocs] = useState<DocMeta[] | null>(null);
  const [open, setOpen] = useState<{ id: number; kind: "form" | "esha" } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const searchRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    api<Catalog>("/api/docs?catalog=1").then(setCatalog).catch((e) => setError(e.message));
    api<{ docs: DocMeta[] }>("/api/docs").then((d) => setDocs(d.docs)).catch((e) => setError(e.message));
  }, []);
  useEffect(() => load(), [load]);
  // Deep link from the AI assistant: /documents?open=<id> opens that draft in its editor.
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get("open"));
    if (!Number.isInteger(id) || id <= 0) return;
    window.history.replaceState(null, "", window.location.pathname);
    api<{ doc: { template: string } }>(`/api/docs?id=${id}`)
      .then(({ doc }) => setOpen({ id, kind: getTemplate(doc.template)?.kind ?? "esha" }))
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!searchRef.current?.contains(e.target as Node)) setSuggest(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const searching = q.trim().length > 0;
  const matches = useMemo(
    () => (searching ? TEMPLATES.map((t) => ({ t, s: rank(t, q.trim()) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.t) : []),
    [q, searching]
  );

  const popular = useMemo(() => {
    if (!catalog) return [];
    const pinned = catalog.pins.map((k) => getTemplate(k)).filter(Boolean) as DocTemplate[];
    const used = [...TEMPLATES].filter((t) => !catalog.pins.includes(t.key)).sort((a, b) => (catalog.usage[b.key] ?? 0) - (catalog.usage[a.key] ?? 0));
    return [...pinned, ...used].slice(0, Math.max(POPULAR_LIMIT, pinned.length));
  }, [catalog]);

  const list = useMemo(() => {
    if (searching) return matches;
    if (tab === "popular") return popular;
    if (tab === "all") return TEMPLATES;
    return TEMPLATES.filter((t) => t.category === tab && (!folder || t.folder === folder));
  }, [searching, matches, tab, popular, folder]);

  async function create(t: DocTemplate) {
    if (busy) return;
    setBusy(t.key);
    setError("");
    try {
      if (t.kind === "esha") {
        const { id } = await api<{ id: number }>("/api/docs", "POST", { template: t.key, title: t.title, data: newDoc(t.key as TemplateId, author) });
        setOpen({ id, kind: "esha" });
      } else {
        const student = catalog?.student ?? { name: author.username, code: author.studentCode, program: "", course: "", phone: "", email: "" };
        const values = prefill(t, student, ymd(new Date()));
        const { id } = await api<{ id: number }>("/api/docs", "POST", { template: t.key, title: t.title, data: { values } });
        setOpen({ id, kind: "form" });
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function togglePin(t: DocTemplate) {
    if (!catalog) return;
    const on = !catalog.pins.includes(t.key);
    setCatalog({ ...catalog, pins: on ? [...catalog.pins, t.key] : catalog.pins.filter((k) => k !== t.key) });
    await api("/api/docs", "POST", { pin: t.key, on }).catch(() => load());
  }

  async function remove(d: DocMeta) {
    if (!window.confirm(`«${d.title}» баримтыг устгах уу?`)) return;
    await api("/api/docs", "DELETE", { id: d.id }).catch(() => {});
    load();
  }

  function onSearchKey(e: React.KeyboardEvent) {
    if (!matches.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setSuggest(true); setActive((a) => Math.min(a + 1, Math.min(matches.length, 8) - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter" && suggest) { e.preventDefault(); setSuggest(false); create(matches[active]); }
    else if (e.key === "Escape") setSuggest(false);
  }

  if (open?.kind === "esha") return <EshaEditor id={open.id} close={() => { setOpen(null); load(); }} />;
  if (open?.kind === "form") return <FormEditor id={open.id} close={() => { setOpen(null); load(); }} />;

  const folderCounts = tab === "ergodol" ? FOLDERS.ergodol.map((f) => [f, TEMPLATES.filter((t) => t.category === "ergodol" && t.folder === f).length] as const) : [];
  const tabLabel = CATEGORIES.find((c) => c.id === tab)?.label ?? "";

  return (
    <div className="page">
      <div className="page-inner dc">
        <header className="page-head dc-head">
          <div>
            <h1>Баримт бичиг</h1>
            <p>Өргөдөл, хүсэлт, ЭША тайлангаа бэлэн загвараар бөглөөд Word эсвэл PDF болгон татаарай. Таны мэдээлэл автоматаар бөглөгдөнө.</p>
          </div>
          <div className="dc-actions">
            {view !== "catalog" && (
              <button className="btn btn-secondary dc-raised" onClick={() => setView("catalog")}><ArrowLeft size={16} /> Загварууд</button>
            )}
            <button className={`btn btn-secondary dc-raised ${view === "mine" ? "on" : ""}`} onClick={() => setView(view === "mine" ? "catalog" : "mine")}>
              <Files size={16} /> Миний баримтууд{docs?.length ? <span className="dc-count">{docs.length}</span> : null}
            </button>
            <button className={`btn btn-secondary dc-raised ${view === "news" ? "on" : ""}`} onClick={() => setView(view === "news" ? "catalog" : "news")}>
              <Newspaper size={16} /> infosys мэдээ
            </button>
          </div>
        </header>

        {error && <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>{error}</div>}

        {view === "news" && <NewsList />}

        {view === "mine" && (
          <section className="card dc-card" aria-label="Миний баримтууд">
            {docs?.length === 0 && <div className="empty">Баримт алга. Загвараас сонгоод эхлээрэй.</div>}
            <ul className="dc-list">
              {docs?.map((d) => {
                const t = getTemplate(d.template);
                return (
                  <li key={d.id} className="dc-row">
                    <button className="dc-row-main" onClick={() => setOpen({ id: d.id, kind: t?.kind ?? "esha" })}>
                      <span className="dc-ico" aria-hidden="true">{t?.kind === "form" ? <FileText size={18} /> : <BookOpen size={18} />}</span>
                      <span className="dc-row-text">
                        <strong>{d.title}</strong>
                        <small>{t ? `${catLabel(t.category)} · ${t.title}` : d.template} · {timeAgo(d.updated_at)}</small>
                      </span>
                      <span className="tag">Ноорог</span>
                    </button>
                    <button className="icon-btn" onClick={() => remove(d)} aria-label={`${d.title} устгах`}><Trash2 size={17} /></button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {view === "catalog" && (
          <section className="card dc-card" aria-label="Загварын сан">
            <div className="dc-tabs" role="tablist">
              {CATEGORIES.map((c) => (
                <button key={c.id} role="tab" aria-selected={!searching && tab === c.id} className="dc-tab"
                  onClick={() => { setTab(c.id as Tab); setFolder(""); setQ(""); }}>
                  {c.label}
                </button>
              ))}
            </div>

            <div className="dc-search" ref={searchRef}>
              <Search size={18} aria-hidden="true" />
              <label htmlFor="dc-q" className="sr-only">Загвар хайх</label>
              <input id="dc-q" className="input" type="search" autoComplete="off" placeholder="Хайх: чөлөө, W, дүн, шилжилт, тайлан…"
                value={q} onChange={(e) => { setQ(e.target.value); setSuggest(true); setActive(0); }} onFocus={() => setSuggest(true)} onKeyDown={onSearchKey}
                role="combobox" aria-expanded={suggest && searching} aria-controls="dc-suggest" />
              {suggest && searching && (
                <ul className="dc-suggest" id="dc-suggest" role="listbox">
                  {matches.length === 0 && <li className="dc-suggest-empty">«{q}» гэсэн загвар олдсонгүй.</li>}
                  {matches.slice(0, 8).map((t, i) => (
                    <li key={t.key} role="option" aria-selected={i === active}>
                      <button onMouseEnter={() => setActive(i)} onClick={() => { setSuggest(false); create(t); }}>
                        <strong><Highlight text={t.title} q={q.trim()} /></strong>
                        <small>{catLabel(t.category)} · {t.folder}</small>
                      </button>
                    </li>
                  ))}
                  {matches.length > 8 && <li className="dc-suggest-all"><button onClick={() => setSuggest(false)}>Бүх {matches.length} үр дүнг харах</button></li>}
                </ul>
              )}
            </div>

            <div className="dc-crumbs">
              <span>Баримт бичиг</span>
              <span aria-hidden="true">›</span>
              <span>{searching ? `«${q.trim()}» хайлт` : tabLabel}</span>
              {folder && <><span aria-hidden="true">›</span><span>{folder}</span></>}
              <span className="dc-crumbs-n">· {list.length} загвар</span>
            </div>

            {folderCounts.length > 0 && !searching && (
              <div className="dc-chips" role="group" aria-label="Хавтас">
                <button className={`dc-chip ${!folder ? "on" : ""}`} onClick={() => setFolder("")}>
                  <FolderOpen size={15} aria-hidden="true" /> Бүгд <span className="dc-chip-n">{folderCounts.reduce((a, [, n]) => a + n, 0)}</span>
                </button>
                {folderCounts.map(([f, n]) => (
                  <button key={f} className={`dc-chip ${folder === f ? "on" : ""}`} onClick={() => setFolder(f)}>
                    <Folder size={15} aria-hidden="true" /> {f} <span className="dc-chip-n">{n}</span>
                  </button>
                ))}
              </div>
            )}

            {tab === "popular" && !searching && (
              <p className="dc-hint">Таны хадгалсан (📌) загварууд эхэнд, дараа нь хамгийн их ашиглагдсан загварууд.</p>
            )}

            <ul className="dc-list">
              {list.map((t) => {
                const pinned = catalog?.pins.includes(t.key) ?? false;
                const n = catalog?.usage[t.key] ?? 0;
                return (
                  <li key={t.key} className="dc-row">
                    <button className="dc-row-main" onClick={() => create(t)} disabled={!!busy} aria-busy={busy === t.key}>
                      <span className="dc-ico" aria-hidden="true">{t.kind === "form" ? <FileText size={18} /> : <BookOpen size={18} />}</span>
                      <span className="dc-row-text">
                        <strong><Highlight text={t.title} q={q.trim()} /></strong>
                        <small>{catLabel(t.category)} · {t.folder} — {t.description}</small>
                      </span>
                      {t.kind === "form" && <span className="tag" title="Албан ёсны маягт биш — стандарт өргөдлийн хэлбэрийн загвар">загвар</span>}
                      {n > 0 && <span className="dc-used">{n} удаа ашигласан</span>}
                      {busy === t.key && <span className="spinner" aria-hidden="true" />}
                    </button>
                    <button className={`icon-btn dc-pin ${pinned ? "on" : ""}`} onClick={() => togglePin(t)} aria-pressed={pinned}
                      aria-label={pinned ? `${t.title}-г Түгээмэлээс хасах` : `${t.title}-г Түгээмэлд хадгалах`} title={pinned ? "Түгээмэлээс хасах" : "Түгээмэлд хадгалах"}>
                      {pinned ? <PinOff size={16} /> : <Pin size={16} />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
