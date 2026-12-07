"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronDown, ExternalLink, RefreshCw, Search } from "lucide-react";
import { api } from "@/lib/client";
import { useSuccessToast } from "@/lib/toast";

type Item = { id: number; title: string; abstract: string; category: string; department: string; published_at: string };
type Status = { count: number; lastSync: string | null; lastError: string | null };
type Page = { items: Item[]; total: number; page: number; pageSize: number; status: Status };

/** infosys news synced into the Hub (same articles the AI assistant can cite). */
export default function NewsList() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [bodies, setBodies] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useSuccessToast(msg, () => setMsg(null));

  const load = useCallback(() => {
    api<Page>(`/api/news?page=${page}${query ? `&q=${encodeURIComponent(query)}` : ""}`).then(setData).catch((e) => setMsg({ ok: false, text: e.message }));
  }, [page, query]);
  useEffect(() => load(), [load]);
  useEffect(() => {
    const t = setTimeout(() => { setQuery(q.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  async function toggle(it: Item) {
    if (openId === it.id) return setOpenId(null);
    setOpenId(it.id);
    if (!bodies[it.id]) {
      const { item } = await api<{ item: Item & { body: string } }>(`/api/news?id=${it.id}`).catch(() => ({ item: { ...it, body: "" } }));
      setBodies((b) => ({ ...b, [it.id]: item.body || it.abstract }));
    }
  }

  async function sync() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ ok: boolean; message: string }>("/api/news", "POST", { sync: true });
      setMsg({ ok: r.ok, text: r.message });
      load();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <section className="card dc-card" aria-label="infosys мэдээ">
      <div className="nl-head">
        <div className="dc-search nl-search">
          <Search size={18} aria-hidden="true" />
          <label htmlFor="nl-q" className="sr-only">Мэдээ хайх</label>
          <input id="nl-q" className="input" type="search" placeholder="Мэдээнээс хайх: хичээл сонголт, тэтгэлэг, шалгалт…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className="btn btn-secondary" onClick={sync} disabled={busy}>
          {busy ? <span className="spinner" aria-hidden="true" /> : <RefreshCw size={16} />} Шинэчлэх
        </button>
      </div>
      <p className="dc-hint">
        infosys.ufe.edu.mn-ийн мэдээ, зарлал{data ? ` · ${data.status.count} мэдээ` : ""}{data?.status.lastSync ? ` · сүүлд ${data.status.lastSync.slice(0, 16)} UTC-д шинэчилсэн` : ""}. AI туслах эдгээрээс хариулж чадна.
      </p>
      {msg && !msg.ok && <div className={`alert ${msg.ok ? "alert-success" : "alert-error"}`} role={msg.ok ? "status" : "alert"} style={{ marginBottom: 12 }}>{msg.text}</div>}
      {data && data.items.length === 0 && (
        <div className="empty">{query ? `«${query}» гэсэн мэдээ олдсонгүй.` : data.status.lastError ?? "Мэдээ хараахан татагдаагүй байна. Календарь → infosys-ээр холбогдоод «Шинэчлэх»-ийг дарна уу."}</div>
      )}
      <ul className="nl-list">
        {data?.items.map((it) => (
          <li key={it.id} className="nl-item">
            <button className="nl-row" onClick={() => toggle(it)} aria-expanded={openId === it.id}>
              <span className="nl-meta">{it.published_at.slice(0, 10)}{it.category ? ` · ${it.category}` : ""}</span>
              <strong>{it.title}</strong>
              {it.abstract && openId !== it.id && <span className="nl-abs">{it.abstract}</span>}
              <ChevronDown size={16} className="nl-chev" aria-hidden="true" />
            </button>
            {openId === it.id && (
              <div className="nl-body">
                {(bodies[it.id] ?? "Уншиж байна…").split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
                <a href={`https://infosys.ufe.edu.mn/news/list/${it.id}`} target="_blank" rel="noreferrer noopener">
                  infosys дээр нээх <ExternalLink size={13} />
                </a>
                {it.department && <span className="nl-dept">{it.department}</span>}
              </div>
            )}
          </li>
        ))}
      </ul>
      {pages > 1 && (
        <div className="nl-pager">
          <button className="btn btn-ghost small" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Өмнөх</button>
          <span>{page} / {pages}</span>
          <button className="btn btn-ghost small" disabled={page >= pages} onClick={() => setPage(page + 1)}>Дараах ›</button>
        </div>
      )}
    </section>
  );
}
