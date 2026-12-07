"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, BookOpen, CalendarDays, FileText, GraduationCap, LogOut, Menu, MessagesSquare, Newspaper, Settings, Sparkles, SquarePen, X } from "lucide-react";
import Avatar from "./Avatar";
import { api, timeAgo } from "@/lib/client";
import { forgetIdentity } from "@/lib/e2e";

type ShellUser = { username: string; email: string; avatar: string; role: "student" | "teacher"; student_code: string | null };
type Notification = { id: number; text: string; link: string; read: number; created_at: string };

const NAV = [
  { href: "/feed", label: "Мэдээ", icon: Newspaper },
  { href: "/messages", label: "Чат", icon: MessagesSquare },
  { href: "/calendar", label: "Календарь", icon: CalendarDays },
  { href: "/documents", label: "Баримт бичиг", icon: FileText },
  { href: "/chat", label: "AI туслах", icon: Sparkles },
  { href: "/handbook", label: "Журам", icon: BookOpen },
  { href: "/teacher", label: "Багшийн хэсэг", icon: GraduationCap, teacherOnly: true },
  { href: "/settings", label: "Тохиргоо", icon: Settings },
];

export default function Shell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [bell, setBell] = useState(false);
  const [notes, setNotes] = useState<{ notifications: Notification[]; unread: number; unreadChats: number }>({ notifications: [], unread: 0, unreadChats: 0 });
  const bellRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    api("/api/notifications").then(setNotes).catch(() => {});
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 12000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    setOpen(false);
    setBell(false);
  }, [pathname]);
  useEffect(() => {
    if (!open && !bell) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && (setOpen(false), setBell(false));
    const onClick = (e: MouseEvent) => bell && !bellRef.current?.contains(e.target as Node) && setBell(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [open, bell]);

  const nav = NAV.filter((n) => !n.teacherOnly || user.role === "teacher");
  const current = nav.find((n) => pathname.startsWith(n.href));

  async function toggleBell() {
    const next = !bell;
    setBell(next);
    if (next && notes.unread) {
      await api("/api/notifications", "POST").catch(() => {});
      setNotes((n) => ({ ...n, unread: 0 }));
    }
  }

  async function newChat() {
    await fetch("/api/chat/new", { method: "POST" });
    window.dispatchEvent(new Event("ufe:new-chat"));
    router.refresh();
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    forgetIdentity();
    router.replace("/login");
    router.refresh();
  }

  const bellButton = (
    <div className="bell" ref={bellRef}>
      <button className="icon-btn" onClick={toggleBell} aria-label={`Мэдэгдэл${notes.unread ? ` (${notes.unread} шинэ)` : ""}`} aria-expanded={bell}>
        <Bell size={19} />
        {notes.unread > 0 && <span className="dot" aria-hidden="true" />}
      </button>
      {bell && (
        <div className="bell-panel" role="dialog" aria-label="Мэдэгдэл">
          <h2>Мэдэгдэл</h2>
          {notes.notifications.length === 0 ? (
            <p className="bell-empty">Одоогоор мэдэгдэл алга. Найзын хүсэлт, шалгалтын тов, зарлал энд харагдана.</p>
          ) : (
            <ul>
              {notes.notifications.map((n) => (
                <li key={n.id} data-unread={!n.read}>
                  <Link href={n.link || "/feed"}>
                    {n.text}
                    <time>{timeAgo(n.created_at)}</time>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="shell">
      <a href="#main" className="skip-link">Үндсэн агуулга руу шилжих</a>
      <div className="scrim" data-open={open} onClick={() => setOpen(false)} aria-hidden="true" />

      <aside className="sidebar" data-open={open} aria-label="Үндсэн цэс">
        <div className="sidebar-top">
          <Link href="/feed" className="brand" style={{ color: "var(--ink)", textDecoration: "none" }}>
            <span className="brand-mark" aria-hidden="true">U</span>
            UFE Hub
          </Link>
          <span style={{ display: "flex", gap: 2 }}>
            <span className="desktop-only">{bellButton}</span>
            <button className="icon-btn mobile-only" onClick={() => setOpen(false)} aria-label="Цэс хаах">
              <X size={20} />
            </button>
          </span>
        </div>

        <nav className="nav">
          {nav.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} aria-current={pathname.startsWith(href) ? "page" : undefined}>
              <Icon size={19} strokeWidth={1.8} />
              <span style={{ flex: 1 }}>{label}</span>
              {href === "/messages" && notes.unreadChats > 0 && <span className="badge">{notes.unreadChats}</span>}
            </Link>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="user-chip">
            <Avatar user={user} />
            <span className="meta">
              <div className="name">{user.username}</div>
              <div className="mail">{user.role === "teacher" ? "Багш" : user.student_code || user.email}</div>
            </span>
            <button className="icon-btn" onClick={logout} aria-label="Гарах" title="Гарах">
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="icon-btn" onClick={() => setOpen(true)} aria-label="Цэс нээх" aria-expanded={open}>
            <Menu size={22} />
          </button>
          <span className="title">{current?.label ?? "UFE Hub"}</span>
          <span style={{ marginLeft: "auto", display: "flex" }}>
            {pathname === "/chat" && (
              <button className="icon-btn" onClick={newChat} aria-label="Шинэ яриа">
                <SquarePen size={19} />
              </button>
            )}
            {bellButton}
          </span>
        </header>
        <div id="main" className="main" tabIndex={-1} style={{ flex: 1, outline: "none" }}>
          {children}
        </div>
      </div>
    </div>
  );
}
