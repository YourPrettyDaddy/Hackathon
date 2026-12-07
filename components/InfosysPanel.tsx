"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, Link2, RefreshCw, Unlink } from "lucide-react";
import { api } from "@/lib/client";
import { useSuccessToast } from "@/lib/toast";

type Semester = { id: number; semesterName: string };
type Status =
  | { connected: false }
  | {
      connected: true; studentCode: string; name: string; profession: string; semesters: Semester[];
      lastSync: string | null; lastSemester: number | null; imported: number;
      termFrom: string | null; termTo: string | null;
    };
type SyncResult = Status & { semesterName: string; added: number; replaced: number };

/** Connect the student's infosys.ufe.edu.mn account and import a semester's timetable into the calendar. */
export default function InfosysPanel({ onImported }: { onImported: () => void }) {
  const [st, setSt] = useState<Status | null>(null);
  const [form, setForm] = useState({ username: "", password: "" });
  const [showPw, setShowPw] = useState(false);
  const [semester, setSemester] = useState<string>("");
  const [busy, setBusy] = useState<"" | "connect" | "sync" | "disconnect" | "term">("");
  const [term, setTerm] = useState({ from: "", to: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useSuccessToast(msg, () => setMsg(null));

  useEffect(() => {
    api<Status>("/api/infosys").then(setSt).catch((e) => setMsg({ ok: false, text: e.message }));
  }, []);
  useEffect(() => {
    if (st?.connected) setTerm({ from: st.termFrom ?? "", to: st.termTo ?? "" });
  }, [st]);
  useEffect(() => {
    if (st?.connected && !semester) setSemester(st.lastSemester ? String(st.lastSemester) : "");
  }, [st, semester]);

  async function sync(semesterId: string) {
    setBusy("sync");
    setMsg(null);
    try {
      const r = await api<SyncResult>("/api/infosys", "POST", { action: "sync", semesterId: semesterId ? Number(semesterId) : undefined });
      setSt(r);
      setSemester(String(r.connected ? r.lastSemester ?? "" : ""));
      setMsg(
        r.added
          ? { ok: true, text: `${r.semesterName}: ${r.added} цаг хичээл календарьт орлоо.${r.replaced ? ` Давхацсан ${r.replaced} гар хичээлийг хаслаа.` : ""}` }
          : { ok: false, text: `${r.semesterName || "Энэ улирал"}-д хичээл алга байна. Өөр улирал сонгоно уу.` }
      );
      onImported();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
      api<Status>("/api/infosys").then(setSt).catch(() => {});
    } finally {
      setBusy("");
    }
  }

  async function connect(e: React.FormEvent) {
    e.preventDefault();
    setBusy("connect");
    setMsg(null);
    try {
      const s = await api<Status>("/api/infosys", "POST", { action: "connect", ...form });
      setForm({ username: "", password: "" });
      setSt(s);
      setBusy("");
      await sync(""); // newest semester that has lessons
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
      setBusy("");
    }
  }

  async function saveTerm(e: React.FormEvent) {
    e.preventDefault();
    setBusy("term");
    setMsg(null);
    try {
      setSt(await api<Status>("/api/infosys", "POST", { action: "term", ...term }));
      setMsg({ ok: true, text: `Хичээл ${term.from} – ${term.to} хооронд календарьт харагдана.` });
      onImported();
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy("");
    }
  }

  async function disconnect() {
    setBusy("disconnect");
    try {
      setSt(await api<Status>("/api/infosys", "DELETE", { removeClasses: false }));
      setSemester("");
      setMsg({ ok: true, text: "infosys холболтыг салгалаа. Оруулсан хуваарь календарьт хэвээр үлдлээ." });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="card infosys" aria-labelledby="infosys-h" style={{ marginBottom: 16 }}>
      <div className="card-head">
        <span className="doc-icon"><Link2 size={18} /></span>
        <div>
          <h2 id="infosys-h">infosys-ээс хуваарь татах</h2>
          <p>
            {st?.connected
              ? [st.name, st.studentCode, st.profession].filter(Boolean).join(" · ") || "Холбогдсон"
              : "infosys.ufe.edu.mn-ийн нэвтрэх мэдээллээрээ нэг удаа холбогдоход хичээлийн хуваарь шууд календарьт орно. Нууц үгийг хадгалахгүй."}
          </p>
        </div>
      </div>

      {msg && !msg.ok && <div className={`alert ${msg.ok ? "alert-success" : "alert-error"}`} role={msg.ok ? "status" : "alert"} style={{ marginBottom: 16 }}>{msg.text}</div>}

      {st === null ? (
        <p className="cal-none">Уншиж байна…</p>
      ) : !st.connected ? (
        <form onSubmit={connect}>
          <div className="form-grid">
            <label className="field">
              <span>Нэвтрэх нэр</span>
              <input className="input" autoComplete="username" placeholder="Оюутны код" value={form.username}
                autoCapitalize="characters" autoCorrect="off" spellCheck={false}
                onChange={(e) => setForm({ ...form, username: e.target.value })} required />
            </label>
            <label className="field">
              <span>Нууц үг</span>
              <span className="input-wrap">
                <input className="input" type={showPw ? "text" : "password"} autoComplete="current-password" value={form.password}
                  autoCapitalize="off" autoCorrect="off" spellCheck={false}
                  onChange={(e) => setForm({ ...form, password: e.target.value })} required />
                <button type="button" className="icon-btn" onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? "Нууц үгийг нуух" : "Нууц үгийг харуулах"} aria-pressed={showPw}>
                  {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>
          </div>
          <div className="form-actions">
            <button className="btn btn-primary" disabled={!!busy}>
              {busy ? <span className="spinner" aria-hidden="true" /> : <Link2 size={16} />} Холбогдох ба татах
            </button>
          </div>
        </form>
      ) : (
        <div className="form-actions" style={{ marginTop: 0, justifyContent: "flex-start" }}>
          <label className="field" style={{ minWidth: 240 }}>
            <span>Улирал</span>
            <select className="input" value={semester} onChange={(e) => setSemester(e.target.value)} disabled={!!busy}>
              <option value="">Хичээлтэй хамгийн сүүлийн улирал</option>
              {st.semesters.map((s) => <option key={s.id} value={s.id}>{s.semesterName}</option>)}
            </select>
          </label>
          <button className="btn btn-primary" style={{ alignSelf: "end" }} onClick={() => sync(semester)} disabled={!!busy}>
            {busy === "sync" ? <span className="spinner" aria-hidden="true" /> : <RefreshCw size={16} />} Хуваарь татах
          </button>
          <button className="btn btn-secondary" style={{ alignSelf: "end" }} onClick={disconnect} disabled={!!busy}>
            <Unlink size={16} /> Салгах
          </button>
          {st.lastSync && <small className="cal-none" style={{ alignSelf: "end" }}>Сүүлд татсан: {st.lastSync.slice(0, 16)} UTC · {st.imported} цаг</small>}
        </div>
      )}

      {st?.connected && st.imported > 0 && (
        <form className="form-actions" style={{ justifyContent: "flex-start" }} onSubmit={saveTerm}>
          <label className="field">
            <span>Хичээл эхлэх</span>
            <input className="input" type="date" value={term.from} onChange={(e) => setTerm({ ...term, from: e.target.value })} required disabled={!!busy} />
          </label>
          <label className="field">
            <span>Хичээл дуусах (шалгалтын 7 хоногоос өмнө)</span>
            <input className="input" type="date" value={term.to} min={term.from || undefined} onChange={(e) => setTerm({ ...term, to: e.target.value })} required disabled={!!busy} />
          </label>
          <button className="btn btn-secondary" style={{ alignSelf: "end" }} disabled={!!busy || (term.from === (st.termFrom ?? "") && term.to === (st.termTo ?? ""))}>
            {busy === "term" ? <span className="spinner" aria-hidden="true" /> : null} Хугацаа хадгалах
          </button>
        </form>
      )}
    </section>
  );
}
