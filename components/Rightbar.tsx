"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Check, GraduationCap, MapPin, Plus, X } from "lucide-react";
import Avatar from "./Avatar";
import { api, WEEKDAYS, ymd, type PublicUser } from "@/lib/client";

type ClassRow = { id: number; title: string; code: string; kind: string; weekday: number; start_time: string; end_time: string; room: string };
type EventRow = { id: number; title: string; kind: string; date: string; start_time: string; location: string };
type Request = PublicUser & { friendship_id: number };

const weekdayOf = (d: Date) => d.getDay() || 7;
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

/** The right column: the student's day, their week at a glance, what's coming, and friend requests. */
export default function Rightbar() {
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [requests, setRequests] = useState<Request[]>([]);
  const [now, setNow] = useState<Date | null>(null);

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
  const todayClasses = classes.filter((c) => c.weekday === weekdayOf(now));
  const todayEvents = events.filter((e) => e.date === today);
  const upcoming = events.filter((e) => e.date > today && e.kind !== "event").slice(0, 4);
  const daysLeft = (date: string) => Math.round((new Date(date + "T00:00:00").getTime() - new Date(today + "T00:00:00").getTime()) / 86400000);

  const weekDate = (i: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + (i + 1 - weekdayOf(now)));
  const weekRange = `${weekDate(0).getMonth() + 1}/${weekDate(0).getDate()} – ${weekDate(6).getMonth() + 1}/${weekDate(6).getDate()}`;

  const answer = async (r: Request, accept: boolean) => {
    await api("/api/friends", accept ? "PATCH" : "DELETE", { id: r.friendship_id }).catch(() => {});
    load();
  };

  return (
    <aside className="rb" aria-label="Таны өдөр">
      <section className="card rb-card">
        <header className="rb-head">
          <span className="tile" aria-hidden="true"><CalendarDays size={18} /></span>
          <div>
            <h2>Өнөөдөр ({WEEKDAYS[weekdayOf(now) - 1].slice(0, 2)})</h2>
            <p>{todayClasses.length ? `${todayClasses.length} хичээл · ${todayClasses[0].start_time} – ${todayClasses.at(-1)!.end_time}` : "Хичээлгүй өдөр"}</p>
          </div>
          <Link href="/calendar" className="btn btn-navy small"><Plus size={13} strokeWidth={2.5} /> Нэмэх</Link>
        </header>
        {todayClasses.length === 0 && todayEvents.length === 0 ? (
          <p className="rb-empty">Өнөөдөр хичээл, шалгалт алга.</p>
        ) : (
          <ul className="day-list">
            {todayEvents.map((e) => (
              <li key={`e${e.id}`} data-kind={e.kind}>
                <time>{e.start_time || "Өдөржин"}</time>
                <span><strong>{e.title}</strong>{e.location && <small><MapPin size={11} aria-hidden="true" /> {e.location}</small>}</span>
              </li>
            ))}
            {todayClasses.map((c) => (
              <li key={`c${c.id}`} data-state={c.end_time < time ? "done" : c.start_time <= time ? "now" : "next"}>
                <time>{c.start_time}</time>
                <span><strong>{c.title}</strong><small>{[c.code, c.room].filter(Boolean).join(" · ")}</small></span>
                {c.start_time <= time && c.end_time >= time && <em>Одоо</em>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card rb-card" aria-labelledby="rb-week">
        <header className="week-head">
          <h2 id="rb-week" className="rb-title">Энэ долоо хоног</h2>
          <small>{weekRange}</small>
        </header>
        <div className="week">
          {WEEKDAYS.map((w, i) => {
            const count = classes.filter((c) => c.weekday === i + 1).length;
            const d = weekDate(i);
            const hasExam = events.some((e) => e.date === ymd(d) && e.kind === "exam");
            return (
              <div key={w} className="week-day" data-today={i + 1 === weekdayOf(now)} data-free={count === 0 && !hasExam}
                title={`${w}: ${count ? `${count} хичээл` : "хичээлгүй"}${hasExam ? ", шалгалттай" : ""}`}>
                <b>{w.slice(0, 2)}</b>
                <span>{d.getDate()}</span>
                <i data-kind={hasExam ? "exam" : count ? "class" : "none"} />
              </div>
            );
          })}
        </div>
      </section>

      {upcoming.length > 0 && (
        <section className="card rb-card" aria-labelledby="rb-up">
          <h2 id="rb-up" className="rb-title"><GraduationCap size={16} aria-hidden="true" /> Ойрын шалгалт</h2>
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
          <h2 id="rb-req" className="rb-title">Найзын хүсэлт</h2>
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
    </aside>
  );
}
