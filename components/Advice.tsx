"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock, CalendarPlus, Check, Clock, GraduationCap, HandHelping, MapPin, Trash2, X } from "lucide-react";
import { dayLabel, MAX_WEEKS, SLOT_LENGTHS } from "@/lib/advice-slots";
import Avatar from "./Avatar";
import Loader from "./Loader";
import { api, ymd, type PublicUser } from "@/lib/client";
import { useSuccessToast } from "@/lib/toast";

type Slot = { id: number; date: string; start_time: string; end_time: string };
type MySlot = Slot & { request_id: number | null; request_status: "pending" | "accepted" | null; booked_by: string | null };
type Mentor = PublicUser & { subjects: string; hours: string; room: string; slots: Slot[] };
type Person = { person_id: number; username: string; student_code: string | null; avatar: string; role: "student" | "teacher" };
type Req = Person & { id: number; course: string; topic: string; date: string; start_time: string; status: "pending" | "accepted" | "declined"; reply: string };
type Data = { profile: { subjects: string; hours: string; room: string } | null; mentors: Mentor[]; mine: Req[]; incoming: Req[]; mySlots: MySlot[]; isTeacher: boolean };

const STATUS = { pending: "Хүлээгдэж байна", accepted: "Зөвшөөрсөн", declined: "Татгалзсан" };
const subjectsOf = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
const asUser = (r: Req): PublicUser => ({ id: r.person_id, username: r.username, student_code: r.student_code, avatar: r.avatar, role: r.role });

export default function Advice() {
  const [data, setData] = useState<Data | null>(null);
  const [who, setWho] = useState<"" | "teacher" | "student">("");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  useSuccessToast(status, () => setStatus(null));

  const load = useCallback(() => api<Data>("/api/advice").then(setData).catch((e) => setStatus({ ok: false, text: e.message })), []);
  useEffect(() => {
    load();
  }, [load]);

  /** Post an action, show the result, reload. Returns true on success. */
  async function act(body: Record<string, unknown>, done?: string) {
    try {
      await api("/api/advice", "POST", body);
      setStatus(done ? { ok: true, text: done } : null);
      await load();
      return true;
    } catch (e) {
      setStatus({ ok: false, text: (e as Error).message });
      return false;
    }
  }

  if (!data) return <Loader page />;
  const mentors = data.mentors.filter((m) => !who || m.role === who);

  return (
    <div className="page">
      <div className="page-inner advice-page">
        <header className="skills-head">
          <h1>Зөвлөгөө</h1>
          <p>ISMD-ийн багш нар болон ментор оюутнуудаас хичээлийнхээ талаар зөвлөгөө авах цаг товлоорой.</p>
        </header>
        {status && !status.ok && <div className={`alert ${status.ok ? "alert-success" : "alert-error"}`} role={status.ok ? "status" : "alert"}>{status.text}</div>}

        {data.incoming.length > 0 && (
          <section aria-labelledby="ad-in">
            <h2 id="ad-in" className="sk-h2">Надад ирсэн хүсэлт <small>{data.incoming.length}</small></h2>
            <div className="ad-list">
              {data.incoming.map((r) => <Incoming key={r.id} req={r} onAnswer={(accept, reply) => act({ action: "answer", id: r.id, accept, reply }, accept ? "Зөвшөөрлөө — хоёулангийн тань календарьт нэмэгдлээ." : "Татгалзлаа.")} />)}
            </div>
          </section>
        )}

        {data.profile ? (
          <SlotManager slots={data.mySlots} onAdded={load} onDelete={(id) => act({ action: "slot-delete", id }, "Цагийг хаслаа.")} report={setStatus} />
        ) : data.isTeacher ? (
          <section className="card ad-become">
            <CalendarPlus size={20} aria-hidden="true" />
            <div>
              <strong>Сул цагаа нээж оюутнуудад цаг өгөх үү?</strong>
              <p>Доорх «Ментороор бүртгүүлэх» хэсэгт хичээл, өрөөгөө бичээд хадгалмагц энд сул цагаа нэмэх боломжтой болно.</p>
            </div>
          </section>
        ) : null}

        {data.mine.length > 0 && (
          <section aria-labelledby="ad-mine">
            <h2 id="ad-mine" className="sk-h2">Миний хүсэлтүүд</h2>
            <div className="ad-list">
              {data.mine.map((r) => (
                <article key={r.id} className="card ad-req">
                  <Avatar user={asUser(r)} size={40} />
                  <div className="ad-req-main">
                    <strong>{r.course}</strong>
                    <small>{r.username} · {r.date} {r.start_time}</small>
                    {r.reply && <p className="ad-reply">«{r.reply}»</p>}
                  </div>
                  <span className="ad-status" data-status={r.status}>{STATUS[r.status]}</span>
                  {r.status === "pending" && (
                    <button className="btn btn-ghost small" onClick={() => act({ action: "cancel", id: r.id })}>Цуцлах</button>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}

        <section aria-labelledby="ad-mentors">
          <div className="sk-people-head">
            <h2 id="ad-mentors" className="sk-h2"><GraduationCap size={17} aria-hidden="true" /> Багш, ментор</h2>
            <div className="sk-chips" role="group" aria-label="Шүүх">
              <button className="sk-chip" aria-pressed={who === ""} onClick={() => setWho("")}>Бүгд</button>
              <button className="sk-chip" aria-pressed={who === "teacher"} onClick={() => setWho("teacher")}>Багш</button>
              <button className="sk-chip" aria-pressed={who === "student"} onClick={() => setWho("student")}>Ментор оюутан</button>
            </div>
          </div>
          {mentors.length === 0 ? (
            <div className="blank">
              <span className="blank-icon" aria-hidden="true"><HandHelping size={24} /></span>
              <strong>Зөвлөх хараахан алга</strong>
              <p>Багш эсвэл ахлах курсын оюутан доороос ментороор бүртгүүлэхэд энд харагдана.</p>
            </div>
          ) : (
            <div className="sk-people">
              {mentors.map((m) => (
                <MentorCard key={m.id} mentor={m} onRequest={(r) => act({ action: "request", mentorId: m.id, ...r }, `${m.username}-д хүсэлт илгээлээ. Хариу ирэхэд мэдэгдэл очно.`)} />
              ))}
            </div>
          )}
        </section>

        <MentorProfile profile={data.profile} onSave={(p) => act({ action: "profile", ...p }, "Ментор профайл хадгалагдлаа.")} onStop={() => act({ action: "stop" }, "Ментороос гарлаа.")} />
      </div>
    </div>
  );
}

function MentorCard({ mentor: m, onRequest }: { mentor: Mentor; onRequest: (r: { course: string; date?: string; start?: string; topic: string; slotId?: number }) => Promise<boolean> }) {
  const subjects = subjectsOf(m.subjects);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ course: subjects[0] ?? "", date: "", start: "", topic: "" });
  const [slotId, setSlotId] = useState<number | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  const hasSlots = m.slots.length > 0;
  const days = [...new Set(m.slots.map((s) => s.date))];
  const picked = m.slots.find((s) => s.id === slotId);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const ok = hasSlots
      ? slotId !== null && (await onRequest({ course: form.course, topic: form.topic, slotId }))
      : await onRequest(form);
    if (ok) {
      setOpen(false);
      setSlotId(null);
      setForm({ course: subjects[0] ?? "", date: "", start: "", topic: "" });
    }
  }

  return (
    <article className="card sk-person">
      <header>
        <Avatar user={m} size={44} />
        <div>
          <strong>{m.username}</strong>
          <small>{m.role === "teacher" ? "Багш" : `Ментор оюутан · ${m.student_code}`}</small>
        </div>
      </header>
      <ul className="sk-tags">{subjects.map((s) => <li key={s}>{s}</li>)}</ul>
      {(m.hours || m.room) && (
        <ul className="ad-meta">
          {m.hours && <li><Clock size={14} aria-hidden="true" /> {m.hours}</li>}
          {m.room && <li><MapPin size={14} aria-hidden="true" /> {m.room}</li>}
        </ul>
      )}
      {open ? (
        <form className="ad-form" onSubmit={submit}>
          <label>Хичээл, сэдэв
            <input className="input" required maxLength={80} list={`subj-${m.id}`} value={form.course} onChange={set("course")} />
            <datalist id={`subj-${m.id}`}>{subjects.map((s) => <option key={s} value={s} />)}</datalist>
          </label>
          {hasSlots ? (
            <fieldset className="ad-slots">
              <legend>Сул цагаас сонгох</legend>
              {days.map((d) => (
                <div key={d} className="ad-slot-day">
                  <span className="ad-slot-date">{dayLabel(d)}</span>
                  <div className="ad-slot-chips">
                    {m.slots.filter((s) => s.date === d).map((s) => (
                      <button type="button" key={s.id} className="sk-chip ad-slot" aria-pressed={slotId === s.id} onClick={() => setSlotId(s.id)}>
                        {s.start_time}–{s.end_time}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {picked && <p className="ad-picked"><Check size={14} aria-hidden="true" /> {dayLabel(picked.date)}, {picked.start_time}–{picked.end_time}</p>}
            </fieldset>
          ) : (
            <div className="ad-when">
              <label>Өдөр<input className="input" type="date" required min={ymd(new Date())} value={form.date} onChange={set("date")} /></label>
              <label>Цаг<input className="input" type="time" required value={form.start} onChange={set("start")} /></label>
            </div>
          )}
          <label>Юу асуух вэ? <span className="ad-opt">(заавал биш)</span>
            <textarea className="input" rows={2} maxLength={500} value={form.topic} onChange={set("topic")} />
          </label>
          <div className="project-form-actions">
            <button type="button" className="btn btn-ghost small" onClick={() => setOpen(false)}>Болих</button>
            <button className="btn btn-primary small" disabled={hasSlots && slotId === null}>Хүсэлт илгээх</button>
          </div>
        </form>
      ) : (
        <div className="sk-person-actions">
          {hasSlots && <span className="ad-free"><CalendarClock size={14} aria-hidden="true" /> {m.slots.length} сул цаг</span>}
          <button className="btn btn-primary small" onClick={() => setOpen(true)}><CalendarClock size={14} /> Цаг авах</button>
        </div>
      )}
    </article>
  );
}

function Incoming({ req: r, onAnswer }: { req: Req; onAnswer: (accept: boolean, reply: string) => void }) {
  const [reply, setReply] = useState("");
  return (
    <article className="card ad-req">
      <Avatar user={asUser(r)} size={40} />
      <div className="ad-req-main">
        <strong>{r.course}</strong>
        <small>{r.username}{r.student_code && ` · ${r.student_code}`} · {r.date} {r.start_time}</small>
        {r.topic && <p className="ad-reply">{r.topic}</p>}
        {r.status === "pending" && (
          <input className="input ad-reply-input" maxLength={300} placeholder="Хариу (заавал биш): жишээ нь «305 тоотод ирээрэй»" value={reply} onChange={(e) => setReply(e.target.value)} />
        )}
      </div>
      {r.status === "pending" ? (
        <div className="ad-actions">
          <button className="btn btn-primary small" onClick={() => onAnswer(true, reply)}><Check size={14} /> Зөвшөөрөх</button>
          <button className="btn btn-ghost small" onClick={() => onAnswer(false, reply)}><X size={14} /> Татгалзах</button>
        </div>
      ) : (
        <span className="ad-status" data-status={r.status}>{STATUS[r.status]}</span>
      )}
    </article>
  );
}

function MentorProfile({ profile, onSave, onStop }: { profile: Data["profile"]; onSave: (p: { subjects: string; hours: string; room: string }) => Promise<boolean>; onStop: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(profile ?? { subjects: "", hours: "", room: "" });
  useEffect(() => setForm(profile ?? { subjects: "", hours: "", room: "" }), [profile]);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  if (!profile && !open)
    return (
      <section className="card ad-become">
        <span className="blank-icon" aria-hidden="true"><HandHelping size={22} /></span>
        <div>
          <strong>Бусдад тусалмаар байна уу?</strong>
          <p>Багш, эсвэл хичээлээ сайн мэддэг оюутан бол ментороор бүртгүүлж, бусдаас зөвлөгөөний хүсэлт аваарай.</p>
        </div>
        <button className="btn btn-soft" onClick={() => setOpen(true)}>Ментор болох</button>
      </section>
    );

  return (
    <section className="card" aria-labelledby="ad-profile">
      <h2 id="ad-profile" className="sk-title"><HandHelping size={17} aria-hidden="true" /> Миний ментор профайл</h2>
      <form className="ad-profile-form" onSubmit={async (e) => { e.preventDefault(); if (await onSave(form)) setOpen(false); }}>
        <label>Зөвлөх хичээл, сэдэв (таслалаар)<input className="input" required maxLength={200} placeholder="MAT115 Математик, Python, ЭША формат" value={form.subjects} onChange={set("subjects")} /></label>
        <label>Боломжит цаг<input className="input" maxLength={120} placeholder="Мягмар, Пүрэв 14:00–16:00" value={form.hours} onChange={set("hours")} /></label>
        <label>Байршил<input className="input" maxLength={60} placeholder="305 тоот, эсвэл Teams" value={form.room} onChange={set("room")} /></label>
        <div className="project-form-actions">
          {profile ? (
            <button type="button" className="btn btn-ghost" onClick={() => window.confirm("Ментороос гарах уу?") && onStop()}>Ментороос гарах</button>
          ) : (
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>Болих</button>
          )}
          <button className="btn btn-primary">Хадгалах</button>
        </div>
      </form>
    </section>
  );
}

/** «Миний сул цаг»: a mentor opens bookable slots (one range split into N-minute slots, optionally weekly). */
function SlotManager({ slots, onAdded, onDelete, report }: {
  slots: MySlot[];
  onAdded: () => unknown;
  onDelete: (id: number) => void;
  report: (s: { ok: boolean; text: string } | null) => void;
}) {
  const [form, setForm] = useState({ date: ymd(new Date(Date.now() + 86_400_000)), from: "14:00", to: "16:00", length: 30, weeks: 1 });
  const [busy, setBusy] = useState(false);
  const days = [...new Set(slots.map((s) => s.date))];
  const free = slots.filter((s) => !s.request_id).length;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api<{ added: number; skipped: number }>("/api/advice", "POST", { action: "slots", ...form });
      report({ ok: true, text: `${r.added} сул цаг нэмэгдлээ.${r.skipped ? ` ${r.skipped} нь өмнө нь байсан.` : ""}` });
      await onAdded();
    } catch (err) {
      report({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card ad-slotman" aria-labelledby="ad-slots-h">
      <h2 id="ad-slots-h" className="sk-title"><CalendarPlus size={17} aria-hidden="true" /> Миний сул цаг <small>{free} сул · {slots.length - free} захиалсан</small></h2>
      <p className="ad-lead">Оюутнууд эдгээр цагаас сонгож зөвлөгөө авах хүсэлт илгээнэ. Хүсэлтийг зөвшөөрөхөд хоёулангийн тань календарьт орно.</p>
      <form className="ad-slot-form" onSubmit={submit}>
        <label>Өдөр<input className="input" type="date" required min={ymd(new Date())} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
        <label>Эхлэх<input className="input" type="time" required value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} /></label>
        <label>Дуусах<input className="input" type="time" required value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} /></label>
        <label>Нэг уулзалт
          <select className="input" value={form.length} onChange={(e) => setForm({ ...form, length: Number(e.target.value) })}>
            {SLOT_LENGTHS.map((l) => <option key={l} value={l}>{l} мин</option>)}
          </select>
        </label>
        <label>Давтах
          <select className="input" value={form.weeks} onChange={(e) => setForm({ ...form, weeks: Number(e.target.value) })}>
            {Array.from({ length: MAX_WEEKS }, (_, i) => i + 1).map((w) => <option key={w} value={w}>{w === 1 ? "Давтахгүй" : `${w} долоо хоног`}</option>)}
          </select>
        </label>
        <button className="btn btn-primary" disabled={busy}>{busy ? <span className="spinner" aria-hidden="true" /> : <CalendarPlus size={16} />} Цаг нээх</button>
      </form>

      {days.length === 0 ? (
        <p className="ad-none">Одоогоор нээлттэй цаг алга. Дээрээс өдөр, цагаа сонгоод «Цаг нээх» дарна уу.</p>
      ) : (
        <div className="ad-myslots">
          {days.map((d) => (
            <div key={d} className="ad-slot-day">
              <span className="ad-slot-date">{dayLabel(d)}</span>
              <div className="ad-slot-chips">
                {slots.filter((s) => s.date === d).map((s) => (
                  <span key={s.id} className="ad-myslot" data-status={s.request_status ?? "free"}>
                    {s.start_time}–{s.end_time}
                    {s.booked_by ? (
                      <small>{s.booked_by}{s.request_status === "pending" ? " · хүлээгдэж буй" : ""}</small>
                    ) : (
                      <button className="icon-btn" onClick={() => onDelete(s.id)} aria-label={`${dayLabel(d)} ${s.start_time} цагийг хасах`}><Trash2 size={13} /></button>
                    )}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
