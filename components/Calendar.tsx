"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarPlus, ChevronLeft, ChevronRight, Download, Ellipsis, FileSpreadsheet, Link2, MapPin, Plus, SearchCheck, Trash2 } from "lucide-react";
import { api, WEEKDAYS, ymd } from "@/lib/client";
import InfosysPanel from "./InfosysPanel";
import { classOnDate } from "@/lib/infosys-map";
import { exportCalendar, parseScheduleWorkbook } from "@/lib/schedule-xlsx";
import { useSuccessToast } from "@/lib/toast";

type ClassRow = { id: number; title: string; code: string; kind: string; weekday: number; start_time: string; end_time: string; room: string; teacher: string; valid_from?: string | null; valid_to?: string | null };
type EventRow = { id: number; exam_id: number | null; title: string; kind: string; date: string; start_time: string; end_time: string; location: string; note: string };

const KIND: Record<string, string> = { lecture: "Лекц", seminar: "Семинар", lab: "Лаб", exam: "Шалгалт", deadline: "Хугацаа", event: "Үйл явдал" };
const MONTHS = ["1-р сар", "2-р сар", "3-р сар", "4-р сар", "5-р сар", "6-р сар", "7-р сар", "8-р сар", "9-р сар", "10-р сар", "11-р сар", "12-р сар"];
const weekdayOf = (d: Date) => d.getDay() || 7; // 1 = Monday … 7 = Sunday

export default function Calendar() {
  const today = useMemo(() => new Date(), []);
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selected, setSelected] = useState(() => ymd(today));
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [scheduleRows, setScheduleRows] = useState(0);
  const [form, setForm] = useState<"" | "event" | "class">("");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  useSuccessToast(status, () => setStatus(null));
  const [busy, setBusy] = useState("");
  const [showInfosys, setShowInfosys] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!moreOpen) return;
    const onClick = (e: MouseEvent) => !moreRef.current?.contains(e.target as Node) && setMoreOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMoreOpen(false);
    window.addEventListener("mousedown", onClick);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [moreOpen]);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    api("/api/calendar").then((d) => {
      setClasses(d.classes);
      setEvents(d.events);
      setScheduleRows(d.scheduleRows);
    }).catch((e) => setStatus({ ok: false, text: e.message }));
  }, []);
  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);

  // 6 weeks starting on the Monday on/before the 1st.
  const days = useMemo(() => {
    const first = new Date(cursor);
    first.setDate(1 - (weekdayOf(cursor) - 1));
    return Array.from({ length: 42 }, (_, i) => new Date(first.getFullYear(), first.getMonth(), first.getDate() + i));
  }, [cursor]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, EventRow[]>();
    for (const e of events) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return map;
  }, [events]);

  // Phones hide grid weeks that lie entirely in the next month.
  const trailing = (idx: number) => {
    const week = Math.floor(idx / 7);
    return days.slice(week * 7, week * 7 + 7).every((x) => x > cursor && x.getMonth() !== cursor.getMonth());
  };
  /** Course code for an exam event: from its title ("MAT115 явцын…") or the matching class title. */
  const codeOf = (e: EventRow) =>
    e.title.match(/\b[A-Z]{2,5}\d{3}[A-Z]?\b/)?.[0] ?? classes.find((c) => c.code && e.title.startsWith(c.title))?.code ?? "";

  const selDate = new Date(selected + "T00:00:00");
  const dayClasses = classes.filter((c) => c.weekday === weekdayOf(selDate) && classOnDate(c, selected));
  const dayEvents = eventsByDate.get(selected) ?? [];

  async function remove(type: "class" | "event", id: number) {
    await api("/api/calendar", "DELETE", { type, id }).catch(() => {});
    load();
  }

  async function importSchedule(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy("import");
    setStatus(null);
    try {
      const rows = await parseScheduleWorkbook(file);
      if (!rows.length) throw new Error("Файлаас шалгалтын мөр олдсонгүй. Хичээлийн код, огноо бүхий хүснэгт мөн эсэхийг шалгана уу.");
      const { imported } = await api("/api/calendar", "POST", { schedule: rows });
      load(); // the infosys term may now end before the first final
      setScheduleRows(imported);
      setStatus({ ok: true, text: `Шалгалтын хуваариас ${imported} мөр уншлаа. Одоо «Шалгалтаа олох» товчийг дарна уу.` });
    } catch (err) {
      setStatus({ ok: false, text: (err as Error).message });
    } finally {
      setBusy("");
    }
  }

  async function match() {
    setBusy("match");
    setStatus(null);
    try {
      const { added, ambiguous } = await api<{ added: { title: string; date: string }[]; ambiguous: string[] }>("/api/calendar", "POST", { match: true });
      const skipped = ambiguous?.length ? ` ${ambiguous.join(", ")}: группээ мэдэхгүй тул алгаслаа — infosys-ээс хуваариа татвал групп тань тодорхой болно.` : "";
      if (!classes.length) setStatus({ ok: false, text: "Эхлээд хичээлүүдээ (кодтой нь) нэмнэ үү — шалгалтыг хичээлийн кодоор хайдаг." });
      else if (!added.length) setStatus({ ok: false, text: "Таны хичээлийн кодуудад тохирох шинэ шалгалт хуваариас олдсонгүй." + skipped });
      else {
        setStatus({ ok: true, text: `${added.length} шалгалт календарьт нэмэгдлээ.` + skipped });
        const first = added.map((a) => a.date).sort()[0];
        setSelected(first);
        setCursor(new Date(+first.slice(0, 4), +first.slice(5, 7) - 1, 1));
      }
      load();
    } catch (err) {
      setStatus({ ok: false, text: (err as Error).message });
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="page">
      <div className="page-inner cal">
        <header className="page-head cal-head">
          <div>
            <h1>Календарь</h1>
            <p>Хичээлийн хуваарь, шалгалт, чухал өдрүүд нэг дор. AI туслахад хуваариа бичээд оруулуулж бас болно.</p>
          </div>
          <div className="cal-tools">
            <button className={`btn ${showInfosys ? "btn-primary" : "btn-secondary"}`} onClick={() => setShowInfosys((v) => !v)} aria-expanded={showInfosys}>
              <Link2 size={16} /> infosys
            </button>
            <input ref={fileRef} type="file" accept=".xlsx,.xls" hidden onChange={importSchedule} />
            <button className="btn btn-secondary cal-tool-extra" onClick={() => fileRef.current?.click()} disabled={busy === "import"}>
              {busy === "import" ? <span className="spinner" aria-hidden="true" /> : <FileSpreadsheet size={16} />} Шалгалтын хуваарь оруулах
            </button>
            <button className="btn btn-secondary cal-tool-extra" onClick={match} disabled={!scheduleRows || busy === "match"} title={scheduleRows ? `${scheduleRows} мөр оруулсан` : "Эхлээд Excel файлаа оруулна уу"}>
              {busy === "match" ? <span className="spinner" aria-hidden="true" /> : <SearchCheck size={16} />} Шалгалтаа олох
            </button>
            <button className="btn btn-secondary cal-tool-extra" onClick={() => exportCalendar(classes, events)} disabled={!classes.length && !events.length}>
              <Download size={16} /> Excel татах
            </button>
            <div className="cal-tool-more" ref={moreRef}>
              <button className="btn btn-secondary" onClick={() => setMoreOpen((o) => !o)} aria-expanded={moreOpen} aria-haspopup="menu">
                {busy ? <span className="spinner" aria-hidden="true" /> : <Ellipsis size={16} />} Бусад
              </button>
              {moreOpen && (
                <div className="pop menu cal-more-menu" role="menu">
                  <button role="menuitem" onClick={() => { setMoreOpen(false); fileRef.current?.click(); }} disabled={busy === "import"}>
                    <FileSpreadsheet size={16} aria-hidden="true" /> Шалгалтын хуваарь оруулах
                  </button>
                  <button role="menuitem" onClick={() => { setMoreOpen(false); match(); }} disabled={!scheduleRows || busy === "match"}>
                    <SearchCheck size={16} aria-hidden="true" /> Шалгалтаа олох{!scheduleRows && <small> — эхлээд Excel оруулна</small>}
                  </button>
                  <button role="menuitem" onClick={() => { setMoreOpen(false); exportCalendar(classes, events); }} disabled={!classes.length && !events.length}>
                    <Download size={16} aria-hidden="true" /> Excel татах
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {status && !status.ok && <div className={`alert ${status.ok ? "alert-success" : "alert-error"}`} role={status.ok ? "status" : "alert"} style={{ marginBottom: 16 }}>{status.text}</div>}

        {showInfosys && <InfosysPanel onImported={load} />}

        <div className="cal-layout">
          <section className="card cal-month" aria-label="Сарын календарь">
            <div className="cal-nav">
              <h2>{cursor.getFullYear()} оны {MONTHS[cursor.getMonth()]}</h2>
              <button className="btn btn-ghost small" onClick={() => { setCursor(new Date(today.getFullYear(), today.getMonth(), 1)); setSelected(ymd(today)); }}>Өнөөдөр</button>
              <button className="icon-btn" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} aria-label="Өмнөх сар"><ChevronLeft size={19} /></button>
              <button className="icon-btn" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} aria-label="Дараах сар"><ChevronRight size={19} /></button>
            </div>
            <div className="cal-grid" role="grid">
              {WEEKDAYS.map((w) => <div key={w} className="cal-dow" role="columnheader">{w.slice(0, 2)}</div>)}
              {days.map((d, idx) => {
                const key = ymd(d);
                const evs = eventsByDate.get(key) ?? [];
                const cls = classes.filter((c) => c.weekday === weekdayOf(d) && classOnDate(c, key));
                const chips = [
                  ...evs.map((e) => ({ id: `e${e.id}`, kind: e.kind, label: e.title, hint: e.title })),
                  ...cls.map((c) => ({ id: `c${c.id}`, kind: "class", label: c.code || c.title, hint: `${c.start_time}–${c.end_time} ${c.title}` })),
                ];
                const examCode = evs.filter((e) => e.kind === "exam").map(codeOf).find(Boolean) ?? "";
                const dotKinds = [...(cls.length ? ["class"] : []), ...new Set(evs.map((e) => e.kind))];
                return (
                  <button key={key} role="gridcell" className="cal-day" onClick={() => setSelected(key)}
                    data-trail={trailing(idx)} data-out={d.getMonth() !== cursor.getMonth()} data-today={key === ymd(today)} aria-selected={key === selected}
                    aria-label={`${d.getMonth() + 1}-р сарын ${d.getDate()}${evs.length ? `, ${evs.length} үйл явдал` : ""}${cls.length ? `, ${cls.length} хичээл` : ""}`}>
                    <span className="cal-num">{d.getDate()}</span>
                    {chips.slice(0, 3).map((c) => <span key={c.id} className="cal-ev" data-kind={c.kind} title={c.hint}>{c.label}</span>)}
                    {chips.length > 3 && <span className="cal-more">+{chips.length - 3}</span>}
                    {dotKinds.length > 0 && (
                      <span className="cal-dots" aria-hidden="true">{dotKinds.map((k) => <i key={k} data-kind={k} />)}</span>
                    )}
                    {examCode && <span className="cal-code" aria-hidden="true">{examCode}</span>}
                  </button>
                );
              })}
            </div>
            <p className="cal-legend" aria-hidden="true">
              <span><i data-kind="class" /> Хичээл</span>
              <span><i data-kind="exam" /> Шалгалт</span>
              <span><i data-kind="deadline" /> Хугацаа</span>
              <span><i data-kind="event" /> Үйл явдал</span>
            </p>
          </section>

          <section className="card cal-daypanel" aria-label="Сонгосон өдөр">
            <div className="cal-nav">
              <h2>{selDate.getMonth() + 1}-р сарын {selDate.getDate()}, {WEEKDAYS[weekdayOf(selDate) - 1]}</h2>
            </div>
            {dayEvents.length === 0 && dayClasses.length === 0 && <p className="cal-none">Энэ өдөр хичээл, үйл явдал алга.</p>}
            <ul className="agenda">
              {dayEvents.map((e) => (
                <li key={`e${e.id}`} data-kind={e.kind}>
                  <span className="agenda-time">{e.start_time || "Өдөржин"}{e.end_time && `–${e.end_time}`}</span>
                  <span className="agenda-main">
                    <strong>{e.title}</strong>
                    <small><span className="tag" data-kind={e.kind}>{KIND[e.kind]}</span>{e.location && <><MapPin size={12} aria-hidden="true" /> {e.location}</>}</small>
                    {e.note && <small>{e.note}</small>}
                  </span>
                  {!e.exam_id && <button className="icon-btn" onClick={() => remove("event", e.id)} aria-label={`${e.title} устгах`}><Trash2 size={16} /></button>}
                </li>
              ))}
              {dayClasses.map((c) => (
                <li key={`c${c.id}`}>
                  <span className="agenda-time">{c.start_time}–{c.end_time}</span>
                  <span className="agenda-main">
                    <strong>{c.title}</strong>
                    <small>{c.code && <>{c.code} · </>}{KIND[c.kind]}{c.room && <> · <MapPin size={12} aria-hidden="true" /> {c.room}</>}{c.teacher && <> · {c.teacher}</>}</small>
                  </span>
                  <button className="icon-btn" onClick={() => remove("class", c.id)} aria-label={`${c.title} хичээлийг хуваариас хасах`}><Trash2 size={16} /></button>
                </li>
              ))}
            </ul>

            <div className="cal-add">
              <button className="btn btn-secondary" aria-expanded={form === "event"} onClick={() => setForm(form === "event" ? "" : "event")}><CalendarPlus size={16} /> Үйл явдал</button>
              <button className="btn btn-secondary" aria-expanded={form === "class"} onClick={() => setForm(form === "class" ? "" : "class")}><Plus size={16} /> Хичээл</button>
            </div>
            {form === "event" && <EventForm date={selected} onDone={() => { setForm(""); load(); }} />}
            {form === "class" && <ClassForm weekday={weekdayOf(selDate)} onDone={() => { setForm(""); load(); }} />}
          </section>
        </div>
      </div>
    </div>
  );
}

function EventForm({ date, onDone }: { date: string; onDone: () => void }) {
  const [v, setV] = useState({ title: "", kind: "exam", date, start: "", end: "", location: "", note: "" });
  const [error, setError] = useState("");
  useEffect(() => setV((x) => ({ ...x, date })), [date]);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((x) => ({ ...x, [k]: e.target.value }));
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/calendar", "POST", { event: v });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <form className="cal-form" onSubmit={submit}>
      <div className="field"><label className="label" htmlFor="ev-title">Гарчиг</label>
        <input id="ev-title" className="input" value={v.title} onChange={set("title")} placeholder="Жишээ: MAT115 улирлын шалгалт" autoFocus /></div>
      <div className="form-grid">
        <div className="field"><label className="label" htmlFor="ev-kind">Төрөл</label>
          <select id="ev-kind" className="input" value={v.kind} onChange={set("kind")}>
            <option value="exam">Шалгалт</option><option value="deadline">Даалгаврын хугацаа</option><option value="event">Үйл явдал</option>
          </select></div>
        <div className="field"><label className="label" htmlFor="ev-date">Огноо</label>
          <input id="ev-date" type="date" className="input" value={v.date} onChange={set("date")} /></div>
        <div className="field"><label className="label" htmlFor="ev-start">Эхлэх цаг</label>
          <input id="ev-start" type="time" className="input" value={v.start} onChange={set("start")} /></div>
        <div className="field"><label className="label" htmlFor="ev-loc">Байршил</label>
          <input id="ev-loc" className="input" value={v.location} onChange={set("location")} placeholder="Өрөө, танхим" /></div>
      </div>
      {error && <span className="error-text" role="alert">{error}</span>}
      <div className="form-actions"><button className="btn btn-primary" disabled={!v.title.trim()}>Нэмэх</button></div>
    </form>
  );
}

function ClassForm({ weekday, onDone }: { weekday: number; onDone: () => void }) {
  const [v, setV] = useState({ title: "", code: "", kind: "lecture", weekday, start: "08:00", end: "09:30", room: "", teacher: "" });
  const [error, setError] = useState("");
  useEffect(() => setV((x) => ({ ...x, weekday })), [weekday]);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((x) => ({ ...x, [k]: e.target.value }));
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/calendar", "POST", { class: v });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <form className="cal-form" onSubmit={submit}>
      <div className="form-grid">
        <div className="field"><label className="label" htmlFor="cl-title">Хичээлийн нэр</label>
          <input id="cl-title" className="input" value={v.title} onChange={set("title")} placeholder="Математик" autoFocus /></div>
        <div className="field"><label className="label" htmlFor="cl-code">Код</label>
          <input id="cl-code" className="input" value={v.code} onChange={set("code")} placeholder="MAT115" /></div>
        <div className="field"><label className="label" htmlFor="cl-day">Гараг</label>
          <select id="cl-day" className="input" value={v.weekday} onChange={set("weekday")}>
            {WEEKDAYS.map((w, i) => <option key={w} value={i + 1}>{w}</option>)}
          </select></div>
        <div className="field"><label className="label" htmlFor="cl-kind">Төрөл</label>
          <select id="cl-kind" className="input" value={v.kind} onChange={set("kind")}>
            <option value="lecture">Лекц</option><option value="seminar">Семинар</option><option value="lab">Лаборатори</option>
          </select></div>
        <div className="field"><label className="label" htmlFor="cl-start">Эхлэх</label>
          <input id="cl-start" type="time" className="input" value={v.start} onChange={set("start")} /></div>
        <div className="field"><label className="label" htmlFor="cl-end">Дуусах</label>
          <input id="cl-end" type="time" className="input" value={v.end} onChange={set("end")} /></div>
        <div className="field"><label className="label" htmlFor="cl-room">Өрөө</label>
          <input id="cl-room" className="input" value={v.room} onChange={set("room")} placeholder="205" /></div>
        <div className="field"><label className="label" htmlFor="cl-teacher">Багш</label>
          <input id="cl-teacher" className="input" value={v.teacher} onChange={set("teacher")} /></div>
      </div>
      {error && <span className="error-text" role="alert">{error}</span>}
      <div className="form-actions"><button className="btn btn-primary" disabled={!v.title.trim()}>Хуваарьт нэмэх</button></div>
    </form>
  );
}
