"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Award, Bell, BookOpen, Building2, CalendarDays, ChevronDown, FileText, Gamepad2, GraduationCap, HandHelping, Heart, LogOut, Megaphone, Menu, MessageCircle, Newspaper, Rocket, Search, Settings, Sparkles, UserPlus, Users, X, type LucideIcon } from "lucide-react";
import Avatar from "./Avatar";
import FramedAvatar from "./Frame";
import LottieArt from "./LottieArt";
import Rightbar from "./Rightbar";
import { api, timeAgo, type PublicUser } from "@/lib/client";
import { forgetIdentity } from "@/lib/e2e";

type ShellUser = { username: string; email: string; avatar: string; frame: string; role: "student" | "teacher"; student_code: string | null };
type Notification = { id: number; text: string; link: string; read: number; created_at: string };
type NavItem = { href: string; label: string; short?: string; icon: LucideIcon; teacherOnly?: boolean };

/** The menu, in labelled sections, so each part of campus life has its own place. */
const GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Өдөр тутам",
    items: [
      { href: "/feed", label: "Мэдээ", icon: Newspaper },
      { href: "/calendar", label: "Календарь", icon: CalendarDays },
      { href: "/messages", label: "Чат", icon: MessageCircle },
    ],
  },
  {
    label: "Суралцахуй",
    items: [
      { href: "/chat", label: "AI туслах", short: "AI", icon: Sparkles },
      { href: "/documents", label: "Баримт бичиг", short: "Баримт", icon: FileText },
      { href: "/games", label: "Тоглоом", icon: Gamepad2 },
      { href: "/handbook", label: "Журам, стандарт", short: "Журам", icon: BookOpen },
    ],
  },
  {
    label: "Хамт олон",
    items: [
      { href: "/community", label: "Хамт олон", short: "Тэнхим", icon: Building2 },
      { href: "/skills", label: "Ур чадвар", short: "Чадвар", icon: Award },
      { href: "/advice", label: "Зөвлөгөө", icon: HandHelping },
      { href: "/friends", label: "Найзууд", icon: Users },
      { href: "/teacher", label: "Багшийн хэсэг", short: "Багш", icon: GraduationCap, teacherOnly: true },
    ],
  },
  { label: "Бүртгэл", items: [{ href: "/settings", label: "Тохиргоо", icon: Settings }] },
];

/** Pages that need the full width between the bars, so the right bar steps aside. */
const WIDE = ["/calendar", "/documents", "/games/make"];

export default function Shell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false); // mobile menu
  const [panel, setPanel] = useState<"" | "bell" | "profile">("");
  const [notes, setNotes] = useState<{ notifications: Notification[]; unread: number; unreadChats: number }>({ notifications: [], unread: 0, unreadChats: 0 });
  const actionsRef = useRef<HTMLDivElement>(null);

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
    setPanel("");
  }, [pathname]);
  useEffect(() => {
    if (!open && !panel) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && (setOpen(false), setPanel(""));
    const onClick = (e: MouseEvent) => panel && !actionsRef.current?.contains(e.target as Node) && setPanel("");
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [open, panel]);

  async function toggleBell() {
    const next = panel === "bell" ? "" : "bell";
    setPanel(next);
    if (next && notes.unread) {
      await api("/api/notifications", "POST").catch(() => {});
      setNotes((n) => ({ ...n, unread: 0 }));
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    forgetIdentity();
    router.replace("/login");
    router.refresh();
  }

  const wide = WIDE.some((p) => pathname.startsWith(p));

  return (
    <div className="app">
      <a href="#main" className="skip-link">Үндсэн агуулга руу шилжих</a>

      <header className="tb">
        <div className="tb-side">
          <button className="icon-btn mobile-only" onClick={() => setOpen(true)} aria-label="Цэс нээх" aria-expanded={open}>
            <Menu size={22} />
          </button>
          <Link href="/feed" className="brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="brand-logo" src="/brand/ufeed-logo.png" alt="Ufeed" width={91} height={30} />
          </Link>
        </div>
        <div className="tb-mid">
          <SearchBox />
        </div>
        <div className="tb-side tb-actions" ref={actionsRef}>
          <button className="icon-btn round" onClick={toggleBell} aria-label={`Мэдэгдэл${notes.unread ? ` (${notes.unread} шинэ)` : ""}`} aria-expanded={panel === "bell"}>
            <Bell size={19} />
            {notes.unread > 0 && <span className="dot" aria-hidden="true" />}
          </button>
          <button className="profile-chip" onClick={() => setPanel(panel === "profile" ? "" : "profile")} aria-expanded={panel === "profile"} aria-haspopup="menu">
            <FramedAvatar user={user} frame={user.frame} size={36} />
            <span className="profile-text">
              <strong>{user.username}</strong>
              <small>{user.role === "teacher" ? "Багш" : user.student_code || user.email}</small>
            </span>
            <ChevronDown size={16} aria-hidden="true" />
          </button>

          {panel === "bell" && (
            <div className="pop bell-panel" role="dialog" aria-label="Мэдэгдэл">
              <header className="bell-head">
                <h2>Мэдэгдэл</h2>
                {notes.notifications.some((n) => !n.read) && <span className="bell-new">{notes.notifications.filter((n) => !n.read).length} шинэ</span>}
              </header>
              {notes.notifications.length === 0 ? (
                <p className="bell-empty">Одоогоор мэдэгдэл алга. Найзын хүсэлт, шалгалтын тов, зарлал энд харагдана.</p>
              ) : (
                <ul>
                  {notes.notifications.map((n) => (
                    <li key={n.id} data-unread={!n.read}>
                      <Link href={n.link === "/messages" && n.text.includes("найзын хүсэлт") ? "/friends" : n.link || "/feed"}>
                        {(() => { const k = noteKind(n.text); const I = NOTE_ICONS[k]; return <span className="bell-ico" data-kind={k} aria-hidden="true"><I size={16} /></span>; })()}
                        <span className="bell-text">
                          {n.text}
                          <time>{timeAgo(n.created_at)}</time>
                        </span>
                        {!n.read && <span className="bell-dot" aria-label="Шинэ" />}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {panel === "profile" && (
            <div className="pop menu" role="menu">
              <Link href="/settings" role="menuitem"><Settings size={17} /> Тохиргоо</Link>
              <button role="menuitem" onClick={logout}><LogOut size={17} /> Гарах</button>
            </div>
          )}
        </div>
      </header>

      <div className="scrim" data-open={open} onClick={() => setOpen(false)} aria-hidden="true" />
      <div className="frame">
        <aside className="lb" data-open={open} aria-label="Үндсэн цэс">
          <button className="icon-btn mobile-only lb-close" onClick={() => setOpen(false)} aria-label="Цэс хаах">
            <X size={20} />
          </button>
          <nav>
            {GROUPS.map((group) => {
              const items = group.items.filter((i) => !i.teacherOnly || user.role === "teacher");
              return (
                <div key={items[0].href}>
                  <p className="lb-label">{group.label}</p>
                  <hr className="lb-rule rail-only" />
                  {items.map(({ href, label, short, icon: Icon }) => (
                    <Link key={href} href={href} className="lb-link" aria-current={pathname.startsWith(href) ? "page" : undefined}>
                      <Icon size={20} aria-hidden="true" />
                      <span className="lb-full">{label}</span>
                      <span className="lb-short">{short ?? label}</span>
                      {href === "/messages" && notes.unreadChats > 0 && <span className="badge">{notes.unreadChats}</span>}
                    </Link>
                  ))}
                </div>
              );
            })}
          </nav>
          <div className="lb-foot">
            <Avatar user={user} size={38} />
            <span>
              <strong>{user.username}</strong>
              <small>{user.role === "teacher" ? "Багш" : user.student_code || user.email}</small>
            </span>
            <button className="icon-btn" onClick={logout} aria-label="Гарах" title="Гарах"><LogOut size={17} /></button>
          </div>
        </aside>

        <div id="main" className="main" tabIndex={-1}>
          {children}
        </div>

        {!wide && <Rightbar />}
      </div>
    </div>
  );
}

type Found = { users: (PublicUser & { friend: boolean })[]; docs: { slug: string; title: string }[] };

/** Search across people (by name or student code) and the handbook. */
function SearchBox() {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [focused, setFocused] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return setFound(null);
    const t = setTimeout(() => api<Found>(`/api/search?q=${encodeURIComponent(term)}`).then(setFound).catch(() => {}), 180);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    setQ("");
    setFocused(false);
  }, [pathname]);
  useEffect(() => {
    const onClick = (e: MouseEvent) => !boxRef.current?.contains(e.target as Node) && setFocused(false);
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, []);

  const empty = found && !found.users.length && !found.docs.length;
  return (
    <div className="search-box" ref={boxRef}>
      <LottieArt src="/animations/snow-leopard-sleeping.json" size={84} className="search-nap" />
      <Search size={17} aria-hidden="true" />
      <label htmlFor="global-search" className="sr-only">Хайх</label>
      <input id="global-search" type="search" autoComplete="off" placeholder="Хүссэн зүйлээ хайгаарай…" value={q}
        onChange={(e) => setQ(e.target.value)} onFocus={() => setFocused(true)} onKeyDown={(e) => e.key === "Escape" && setFocused(false)} />
      {focused && found && (
        <div className="pop search-results">
          {empty && <p className="bell-empty">«{q.trim()}» гэж хайхад юу ч олдсонгүй.</p>}
          {found.users.length > 0 && <h2>Хүмүүс</h2>}
          {found.users.map((u) => (
            <Link key={u.id} href={`/u/${u.id}`} className="search-row">
              <Avatar user={u} size={34} />
              <span><strong>{u.username}</strong><small>{u.role === "teacher" ? "Багш" : u.student_code}</small></span>
              {u.friend ? <MessageCircle size={16} aria-hidden="true" /> : <UserPlus size={16} aria-hidden="true" />}
            </Link>
          ))}
          {found.docs.length > 0 && <h2>Журам, стандарт</h2>}
          {found.docs.map((d) => (
            <Link key={d.slug} href={`/handbook/${d.slug}`} className="search-row">
              <span className="row-icon" aria-hidden="true"><BookOpen size={16} /></span>
              <span><strong>{d.title}</strong></span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/** Pick an icon for a notification from its text (notifications are stored as plain sentences). */
type NoteKind = "friend" | "team" | "comment" | "exam" | "announce" | "react" | "other";
function noteKind(t: string): NoteKind {
  const x = t.toLowerCase();
  if (/найз/.test(x)) return "friend";
  if (/төсл|баг|нэгдэх/.test(x)) return "team";
  if (/сэтгэгдэл|хариулав|дурдлаа/.test(x)) return "comment";
  if (/шалгалт|хуваар|цаг товл|зөвлөгөө|календар/.test(x)) return "exam";
  if (/зарлал|анги/.test(x)) return "announce";
  if (/реакц|таалагд|санал/.test(x)) return "react";
  return "other";
}
const NOTE_ICONS: Record<NoteKind, typeof Bell> = {
  friend: UserPlus, team: Rocket, comment: MessageCircle, exam: CalendarDays, announce: Megaphone, react: Heart, other: Bell,
};
