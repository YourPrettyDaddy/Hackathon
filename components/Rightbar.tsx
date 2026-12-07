"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, BookOpen, CalendarDays, Check, FileText, Sparkles, Users, X } from "lucide-react";
import Avatar from "./Avatar";
import { api, WEEKDAYS, ymd, type PublicUser } from "@/lib/client";

type ClassRow = { id: number; title: string; code: string; kind: string; weekday: number; start_time: string; end_time: string; room: string };
type EventRow = { id: number; title: string; kind: string; date: string; start_time: string; location: string };
type Request = PublicUser & { friendship_id: number };

const weekdayOf = (d: Date) => d.getDay() || 7;
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const KIND: Record<string, string> = { lecture: "Лекц", seminar: "Семинар", lab: "Лаборатори", exam: "Шалгалт", deadline: "Хугацаа", event: "Үйл явдал" };

const ASKS = [
  "Өнөөдрийн хуваарийг минь товчлоод өгөөч",
  "Шалгалтын хуваариас миний шалгалтуудыг олоод календарьт нэмээд өгөөч",
  "Бие даалтын ЭША формат ямар байх ёстой вэ?",
];
const QUICK = [
  { href: "/calendar", label: "Календарь", icon: CalendarDays },
  { href: "/documents", label: "Баримт бичиг", icon: FileText },
  { href: "/friends", label: "Найзууд", icon: Users },
  { href: "/handbook", label: "Журам", icon: BookOpen },
];

/** The right rail: the day's agenda under a week strip, the assistant, shortcuts and friend requests. */
export default function Rightbar() {
  const router = useRouter();
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [requests, setRequests] = useState<Request[]>([]);
  const [now, setNow] = useState<Date | null>(null);
  const [picked, setPicked] = useState<string | null>(null); // a day chosen in the week strip

  const load = useCallback(() => {
    api("/api/calendar").then((d) => { setClasses(d.classes); setEvents(d.events); }).catch(() => {});
    api("/api/friends").then((d) => setRequests(d.incoming)).catch(() => {});
  }, []);
  useEffect(() => {
    setNow(new Date());
    load();
    const a = setInterval(load, 20000);
    const b = setInterval(() => setNow(new Date()), 60000);
    window.addEventListener("hub:calendar-changed", load);
    return () => {
      clearInterval(a);
      clearInterval(b);
      window.removeEventListener("hub:calendar-changed", load);
    };
  }, [load]);

  if (!now) return <aside className="rb" aria-label="Таны өдөр" />;

  const today = ymd(now);
  const time = hhmm(now);
  const weekDate = (i: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + (i + 1 - weekdayOf(now)));
  const shownKey = picked ?? today;
  const shown = new Date(shownKey + "T00:00:00");
  const isToday = shownKey === today;

  // The chosen day's agenda: dated events first, then that weekday's classes, by time.
  const agenda = [
    ...events.filter((e) => e.date === shownKey).map((e) => ({ key: `e${e.id}`, title: e.title, sub: [KIND[e.kind], e.location].filter(Boolean).join(" · "), time: e.start_time || "Өдөржин", kind: e.kind, now: false, done: false })),
    ...classes.filter((c) => c.weekday === weekdayOf(shown)).map((c) => ({
      key: `c${c.id}`, title: c.title, sub: [c.code, KIND[c.kind], c.room].filter(Boolean).join(" · "), time: `${c.start_time}–${c.end_time}`, kind: c.kind,
      now: isToday && c.start_time <= time && c.end_time >= time, done: isToday && c.end_time < time,
    })),
  ].sort((a, b) => a.time.localeCompare(b.time));

  const upcoming = events.filter((e) => e.date > today && e.kind !== "event").slice(0, 3);
  const daysLeft = (date: string) => Math.round((new Date(date + "T00:00:00").getTime() - new Date(today + "T00:00:00").getTime()) / 86400000);

  const ask = (q: string) => {
    try {
      sessionStorage.setItem("ufe:prefill", q);
    } catch {}
    router.push("/chat");
  };
  const answer = async (r: Request, accept: boolean) => {
    await api("/api/friends", accept ? "PATCH" : "DELETE", { id: r.friendship_id }).catch(() => {});
    load();
  };

  return (
    <aside className="rb" aria-label="Таны өдөр">
      <section className="card rb-card" aria-labelledby="rb-day">
        <header className="rb-section">
          <h2 id="rb-day">{isToday ? "Өнөөдрийн хуваарь" : "Өдрийн хуваарь"}</h2>
          <Link href="/calendar">Бүгдийг харах</Link>
        </header>
        <div className="datebox">
          <strong>{String(shown.getDate()).padStart(2, "0")}</strong>
          <span>{shown.getMonth() + 1}-р сар<br />{WEEKDAYS[weekdayOf(shown) - 1]}</span>
        </div>
        <div className="miniweek" role="group" aria-label="Долоо хоногийн өдөр сонгох">
          {WEEKDAYS.map((w, i) => {
            const d = weekDate(i);
            const key = ymd(d);
            const hasExam = events.some((e) => e.date === key && e.kind === "exam");
            return (
              <button key={w} className="day" aria-pressed={key === shownKey} data-today={key === today} onClick={() => setPicked(key === today ? null : key)}
                aria-label={`${w}, ${d.getDate()}${hasExam ? ", шалгалттай" : ""}`}>
                <small>{w.slice(0, 2)}</small>
                {d.getDate()}
                <i data-exam={hasExam} />
              </button>
            );
          })}
        </div>
        {agenda.length === 0 ? (
          <p className="rb-empty">{isToday ? "Өнөөдөр хичээл, шалгалт алга." : "Энэ өдөр хичээл, шалгалт алга."}</p>
        ) : (
          <ul className="eventlines">
            {agenda.map((a) => (
              <li key={a.key} data-kind={a.kind} data-done={a.done}>
                <i aria-hidden="true" />
                <span><strong>{a.title}</strong><small>{a.sub}</small></span>
                <time>{a.now ? <em>Одоо</em> : a.time}</time>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card rb-card ai-card" aria-labelledby="rb-ai">
        <header className="ai-head">
          <span className="ai-icon" aria-hidden="true"><Sparkles size={18} /></span>
          <div>
            <h2 id="rb-ai">AI туслах</h2>
            <p>Хуваарь, журам, форматын талаар асуу.</p>
          </div>
        </header>
        {ASKS.map((q) => (
          <button key={q} className="askchip" onClick={() => ask(q)}>
            <span>{q}</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        ))}
      </section>

      {upcoming.length > 0 && (
        <section className="card rb-card" aria-labelledby="rb-up">
          <header className="rb-section">
            <h2 id="rb-up">Ойрын шалгалт</h2>
          </header>
          <ul className="up-list">
            {upcoming.map((e) => (
              <li key={e.id}>
                <span><strong>{e.title}</strong><small>{e.date.slice(5).replace("-", "/")}{e.start_time && ` · ${e.start_time}`}{e.location && ` · ${e.location}`}</small></span>
                <em data-soon={daysLeft(e.date) <= 3}>{daysLeft(e.date)} хоног</em>
              </li>
            ))}
          </ul>
        </section>
      )}

      {requests.length > 0 && (
        <section className="card rb-card" aria-labelledby="rb-req">
          <header className="rb-section">
            <h2 id="rb-req">Найзын хүсэлт</h2>
            <Link href="/friends">Бүгд</Link>
          </header>
          <ul className="req-list">
            {requests.map((r) => (
              <li key={r.id}>
                <Avatar user={r} size={34} />
                <span><strong>{r.username}</strong><small>{r.student_code}</small></span>
                <button className="icon-btn round accept" onClick={() => answer(r, true)} aria-label={`${r.username}-г зөвшөөрөх`}><Check size={17} /></button>
                <button className="icon-btn round" onClick={() => answer(r, false)} aria-label={`${r.username}-г татгалзах`}><X size={17} /></button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card rb-card" aria-labelledby="rb-quick">
        <header className="rb-section">
          <h2 id="rb-quick">Шуурхай холбоос</h2>
        </header>
        <div className="quickgrid">
          {QUICK.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="quick"><Icon size={16} aria-hidden="true" /> {label}</Link>
          ))}
        </div>
      </section>
    </aside>
  );
}
