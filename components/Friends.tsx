"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, GraduationCap, Mail, MessageCircle, Phone, Search, UserMinus, UserPlus, X } from "lucide-react";
import Avatar from "./Avatar";
import { api, type PublicUser } from "@/lib/client";
import { useSuccessToast } from "@/lib/toast";

type Person = PublicUser & { friendship_id?: number; email?: string; phone?: string };
type Data = { friends: Person[]; incoming: Person[]; outgoing: Person[] };

/** "99112233" → "9911 2233", as people read phone numbers here. */
const phoneText = (p: string) => (/^\d{8}$/.test(p) ? `${p.slice(0, 4)} ${p.slice(4)}` : p);

/**
 * Friends, as cards: who they are and, under that, how to reach them. Pressing a card opens
 * the person's profile, where the chat starts. Requests wait in a list above the cards.
 */
export default function Friends({ me }: { me: Person }) {
  const router = useRouter();
  const params = useSearchParams();
  const [data, setData] = useState<Data | null>(null);
  const [search, setSearch] = useState("");
  const [code, setCode] = useState(params.get("code")?.toUpperCase() ?? "");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  useSuccessToast(status, () => setStatus(null));
  const [profile, setProfile] = useState<Person | null>(null);
  const [arrived, setArrived] = useState(false);

  const load = useCallback(() => api<Data>("/api/friends").then(setData).catch((e) => setStatus({ ok: false, text: e.message })), []);
  useEffect(() => {
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [load]);
  // Cards come in one after another, once: later refreshes must not replay it.
  useEffect(() => {
    if (!data || arrived) return;
    const t = setTimeout(() => setArrived(true), 1800);
    return () => clearTimeout(t);
  }, [data, arrived]);

  async function request(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await api<{ username: string; accepted?: boolean }>("/api/friends", "POST", { code });
      setStatus({ ok: true, text: r.accepted ? `${r.username} таны найз боллоо.` : `${r.username}-д хүсэлт илгээлээ.` });
      setCode("");
      load();
    } catch (err) {
      setStatus({ ok: false, text: (err as Error).message });
    }
  }
  const answer = async (f: Person, accept: boolean) => {
    await api("/api/friends", accept ? "PATCH" : "DELETE", { id: f.friendship_id }).catch(() => {});
    load();
  };

  const term = search.trim().toLowerCase();
  const matches = (p: Person) => !term || p.username.toLowerCase().includes(term) || (p.student_code ?? "").toLowerCase().includes(term);
  const people = data ? [{ ...me, isYou: true }, ...data.friends.map((f) => ({ ...f, isYou: false }))].filter(matches) : [];

  return (
    <div className="page people-page">
      <div className="page-inner friends-page">
        <header className="friends-head">
          <h1 className="sr-only">Найзууд</h1>
          <div className="search-box people-search">
            <Search size={17} aria-hidden="true" />
            <label htmlFor="people-search" className="sr-only">Найзуудаас хайх</label>
            <input id="people-search" type="search" placeholder="Найзуудаас хайх" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <form onSubmit={request} className="add-friend">
            <label htmlFor="friend-code" className="sr-only">Оюутны кодоор найз нэмэх</label>
            <input id="friend-code" className="input" placeholder="Оюутны код: B26FA1315" autoCapitalize="characters" autoComplete="off"
              value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <button className="btn btn-primary" disabled={!code.trim()}><UserPlus size={16} /> Найз нэмэх</button>
          </form>
        </header>
        {status && !status.ok && <div className={`alert ${status.ok ? "alert-success" : "alert-error"}`} role={status.ok ? "status" : "alert"}>{status.text}</div>}

        {data && (data.incoming.length > 0 || data.outgoing.length > 0) && !term && (
          <section aria-labelledby="fr-req">
            <h2 id="fr-req">Хүсэлтүүд</h2>
            <ul className="card request-rows">
              {data.incoming.map((f) => (
                <li key={f.id}>
                  <Avatar user={f} size={40} />
                  <span><strong>{f.username}</strong><small>{f.student_code ?? "Багш"} · танд хүсэлт илгээсэн</small></span>
                  <button className="btn btn-primary small" onClick={() => answer(f, true)}><Check size={14} /> Зөвшөөрөх</button>
                  <button className="btn btn-ghost small" onClick={() => answer(f, false)}>Татгалзах</button>
                </li>
              ))}
              {data.outgoing.map((f) => (
                <li key={f.id}>
                  <Avatar user={f} size={40} />
                  <span><strong>{f.username}</strong><small>{f.student_code ?? "Багш"} · хариу хүлээж байна</small></span>
                  <button className="btn btn-ghost small" onClick={() => answer(f, false)}>Цуцлах</button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="fr-all" className={arrived ? undefined : "arriving"}>
          <h2 id="fr-all">Миний найзууд {data && <small>{data.friends.length} найз</small>}</h2>
          {data && people.length === 0 && <p className="people-none">«{search.trim()}» гэж хайхад хэн ч олдсонгүй.</p>}
          <div className="people-grid">
            {people.map((p, i) => (
              <PersonCard key={p.id} person={p} isYou={p.isYou} order={i} onOpen={() => setProfile(p)} />
            ))}
          </div>
          {data?.friends.length === 0 && !term && (
            <p className="people-none">Одоогоор зөвхөн та байна. Дээрх талбарт ангийнхаа хүний оюутны кодыг бичээд найз нэмээрэй.</p>
          )}
        </section>
      </div>

      {profile && (
        <ProfileDialog
          person={profile}
          isYou={profile.id === me.id}
          close={() => setProfile(null)}
          onChat={() => router.push(`/messages?with=${profile.id}`)}
          onRemove={async () => {
            await answer(profile, false);
            setProfile(null);
          }}
        />
      )}
    </div>
  );
}

function PersonCard({ person, isYou, order, onOpen }: { person: Person; isYou: boolean; order: number; onOpen: () => void }) {
  return (
    <button type="button" className="person-card" data-you={isYou} onClick={onOpen} style={{ "--order": order } as React.CSSProperties}>
      <span className="person-banner">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {person.avatar && <img src={person.avatar} alt="" />}
      </span>
      {person.role === "teacher" && <span className="person-chip"><GraduationCap size={13} aria-hidden="true" /> Багш</span>}
      {isYou && <span className="person-chip you">Та</span>}
      <Avatar user={person} size={64} />
      <span className="person-body">
        <strong>{person.username}</strong>
        <span className="person-role">{person.role === "teacher" ? "Багш" : "Оюутан"}</span>
        <span className="person-contact">
          {person.student_code && <span>{person.student_code}</span>}
          {person.email && <span title={person.email}>{person.email}</span>}
          {person.phone && <span>{phoneText(person.phone)}</span>}
        </span>
      </span>
    </button>
  );
}

function ProfileDialog({ person, isYou, close, onChat, onRemove }: { person: Person; isYou: boolean; close: () => void; onChat: () => void; onRemove: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  return (
    <div className="dialog-scrim" onClick={close}>
      <div className="dialog profile-dialog" role="dialog" aria-modal="true" aria-labelledby="profile-name" onClick={(e) => e.stopPropagation()}>
        <span className="person-banner">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {person.avatar && <img src={person.avatar} alt="" />}
        </span>
        <button ref={closeRef} className="icon-btn round profile-close" onClick={close} aria-label="Хаах"><X size={18} /></button>
        <Avatar user={person} size={88} />
        <h2 id="profile-name">{person.username}</h2>
        <p className="person-role">{person.role === "teacher" ? "Багш" : "Оюутан"}{person.student_code && ` · ${person.student_code}`}</p>
        {(person.email || person.phone) && (
          <ul className="profile-lines">
            {person.email && <li><Mail size={16} aria-hidden="true" /> {person.email}</li>}
            {person.phone && <li><Phone size={16} aria-hidden="true" /> {phoneText(person.phone)}</li>}
          </ul>
        )}
        {!isYou && (
          <div className="profile-actions">
            <button className="btn btn-primary" onClick={onChat}><MessageCircle size={16} /> Чат бичих</button>
            {confirming ? (
              <button className="btn btn-danger" onClick={onRemove}>Тийм, найзаас хасах</button>
            ) : (
              <button className="btn btn-ghost" onClick={() => setConfirming(true)}><UserMinus size={16} /> Найзаас хасах</button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
