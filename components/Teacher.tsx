"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CalendarPlus, Megaphone, Plus, Trash2, UserPlus, X } from "lucide-react";
import Avatar from "./Avatar";
import { api, type PublicUser } from "@/lib/client";
import { useSuccessToast } from "@/lib/toast";

type Exam = { id: number; title: string; date: string; start_time: string; end_time: string; location: string; note: string };
type Cohort = { id: number; name: string; members: PublicUser[]; exams: Exam[] };

export default function Teacher() {
  const [cohorts, setCohorts] = useState<Cohort[] | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(() => api<{ cohorts: Cohort[] }>("/api/cohorts").then((d) => setCohorts(d.cohorts)).catch((e) => setError(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/cohorts", "POST", { action: "create", name });
      setName("");
      setError("");
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="page">
      <div className="page-inner">
        <header className="page-head">
          <h1>Багшийн хэсэг</h1>
          <p>Ангиа үүсгээд оюутнуудаа кодоор нь нэмнэ. Товлосон шалгалт оюутан бүрийн календарьт орж, мэдэгдэл очно. Зарлалыг <Link href="/feed">«Мэдээ»</Link> хэсгээс ангиа сонгож, оюутнаа дурдан нийтэлнэ.</p>
        </header>

        <form className="card inline-form" onSubmit={create}>
          <div className="field" style={{ flex: 1 }}>
            <label className="label" htmlFor="cohort-name">Шинэ анги</label>
            <input id="cohort-name" className="input" placeholder="Жишээ: ISMD 1А — Математик" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <button className="btn btn-primary" disabled={!name.trim()}><Plus size={16} /> Анги үүсгэх</button>
        </form>
        {error && <div className="alert alert-error" role="alert" style={{ marginTop: 12 }}>{error}</div>}

        {cohorts?.length === 0 && <div className="empty">Анги алга. Дээрх талбарт нэрийг нь бичээд эхний ангиа үүсгээрэй.</div>}
        {cohorts?.map((c) => <CohortCard key={c.id} cohort={c} reload={load} />)}
      </div>
    </div>
  );
}

function CohortCard({ cohort, reload }: { cohort: Cohort; reload: () => void }) {
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  useSuccessToast(status, () => setStatus(null));
  const [examOpen, setExamOpen] = useState(false);
  const [exam, setExam] = useState({ title: "", date: "", start: "", end: "", location: "", note: "" });
  const setE = (k: keyof typeof exam) => (e: React.ChangeEvent<HTMLInputElement>) => setExam((x) => ({ ...x, [k]: e.target.value }));

  async function act(body: Record<string, unknown>, method = "POST", done?: string) {
    try {
      const r = await api("/api/cohorts", method, { cohortId: cohort.id, ...body });
      setStatus(done ? { ok: true, text: done.replace("{n}", String(r.notified ?? "")) } : null);
      reload();
      return true;
    } catch (err) {
      setStatus({ ok: false, text: (err as Error).message });
      return false;
    }
  }

  return (
    <section className="card cohort" aria-labelledby={`co-${cohort.id}`}>
      <div className="cohort-head">
        <h2 id={`co-${cohort.id}`}>{cohort.name}</h2>
        <span className="tag">{cohort.members.length} оюутан</span>
        <Link className="btn btn-ghost small" href="/feed"><Megaphone size={15} /> Зарлал бичих</Link>
        <button className="icon-btn" aria-label={`${cohort.name} ангийг устгах`}
          onClick={() => window.confirm(`«${cohort.name}» ангийг устгах уу? Товлосон шалгалтууд оюутнуудын календариас хасагдана.`) && act({}, "DELETE")}>
          <Trash2 size={17} />
        </button>
      </div>
      {status && !status.ok && <div className={`alert ${status.ok ? "alert-success" : "alert-error"}`} role={status.ok ? "status" : "alert"}>{status.text}</div>}

      <div className="cohort-cols">
        <div>
          <h3>Оюутнууд</h3>
          <form className="row" onSubmit={async (e) => { e.preventDefault(); if (await act({ action: "add", code }, "POST", "Оюутан нэмэгдлээ.")) setCode(""); }}>
            <label htmlFor={`code-${cohort.id}`} className="sr-only">Оюутны код</label>
            <input id={`code-${cohort.id}`} className="input" placeholder="Оюутны код: B26FA1315" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <button className="btn btn-secondary" disabled={!code.trim()}><UserPlus size={16} /> Нэмэх</button>
          </form>
          {cohort.members.length === 0 && <p className="cal-none">Оюутан нэмээгүй байна.</p>}
          <ul className="member-list">
            {cohort.members.map((m) => (
              <li key={m.id}>
                <Avatar user={m} size={30} />
                <span><strong>{m.username}</strong> <small>{m.student_code}</small></span>
                <button className="icon-btn" onClick={() => act({ userId: m.id }, "DELETE")} aria-label={`${m.username}-г ангиас хасах`}><X size={16} /></button>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3>Шалгалт</h3>
          {cohort.exams.length === 0 && !examOpen && <p className="cal-none">Товлосон шалгалт алга.</p>}
          <ul className="agenda">
            {cohort.exams.map((x) => (
              <li key={x.id} data-kind="exam">
                <span className="agenda-time">{x.date.slice(5).replace("-", "/")}<br />{x.start_time}</span>
                <span className="agenda-main"><strong>{x.title}</strong><small>{[x.location, x.note].filter(Boolean).join(" · ")}</small></span>
                <button className="icon-btn" onClick={() => window.confirm("Шалгалтыг цуцлах уу? Оюутнуудад мэдэгдэл очно.") && act({ examId: x.id }, "DELETE", "Шалгалт цуцлагдлаа.")} aria-label={`${x.title} цуцлах`}><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
          {examOpen ? (
            <form className="cal-form" onSubmit={async (e) => {
              e.preventDefault();
              if (await act({ action: "exam", ...exam }, "POST", "Шалгалт товлогдлоо — {n} оюутны календарьт нэмэгдэж, мэдэгдэл очлоо.")) {
                setExam({ title: "", date: "", start: "", end: "", location: "", note: "" });
                setExamOpen(false);
              }
            }}>
              <div className="field"><label className="label" htmlFor={`x-t-${cohort.id}`}>Шалгалтын нэр</label>
                <input id={`x-t-${cohort.id}`} className="input" placeholder="Жишээ: Явцын шалгалт 2" value={exam.title} onChange={setE("title")} autoFocus /></div>
              <div className="form-grid">
                <div className="field"><label className="label" htmlFor={`x-d-${cohort.id}`}>Огноо</label>
                  <input id={`x-d-${cohort.id}`} type="date" className="input" value={exam.date} onChange={setE("date")} /></div>
                <div className="field"><label className="label" htmlFor={`x-s-${cohort.id}`}>Эхлэх цаг</label>
                  <input id={`x-s-${cohort.id}`} type="time" className="input" value={exam.start} onChange={setE("start")} /></div>
                <div className="field"><label className="label" htmlFor={`x-l-${cohort.id}`}>Өрөө</label>
                  <input id={`x-l-${cohort.id}`} className="input" value={exam.location} onChange={setE("location")} /></div>
                <div className="field"><label className="label" htmlFor={`x-n-${cohort.id}`}>Тэмдэглэл</label>
                  <input id={`x-n-${cohort.id}`} className="input" placeholder="Хамрах сэдэв, авчрах зүйл" value={exam.note} onChange={setE("note")} /></div>
              </div>
              <div className="form-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setExamOpen(false)}>Болих</button>
                <button className="btn btn-primary" disabled={!exam.title.trim() || !exam.date}>Товлох</button>
              </div>
            </form>
          ) : (
            <button className="btn btn-secondary" onClick={() => setExamOpen(true)}><CalendarPlus size={16} /> Шалгалт товлох</button>
          )}
        </div>
      </div>
    </section>
  );
}
