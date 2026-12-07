"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Check, Clock, GraduationCap, MessageCircle, UserPlus, Users, X } from "lucide-react";
import Avatar from "./Avatar";
import { api, type PublicUser } from "@/lib/client";

type Friend = PublicUser & { friendship_id: number };
type Data = { friends: Friend[]; incoming: Friend[]; outgoing: Friend[] };

/** A soft banner tint per person, so cards without a photo still differ. */
const hueOf = (name: string) => [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

export default function Friends({ me }: { me: PublicUser }) {
  const router = useRouter();
  const params = useSearchParams();
  const [data, setData] = useState<Data | null>(null);
  const [code, setCode] = useState(params.get("code")?.toUpperCase() ?? "");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(() => api<Data>("/api/friends").then(setData).catch((e) => setStatus({ ok: false, text: e.message })), []);
  useEffect(() => {
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [load]);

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
  const answer = async (f: Friend, accept: boolean) => {
    await api("/api/friends", accept ? "PATCH" : "DELETE", { id: f.friendship_id }).catch(() => {});
    load();
  };
  const unfriend = async (f: Friend) => {
    if (!window.confirm(`${f.username}-г найзаас хасах уу?`)) return;
    answer(f, false);
  };

  return (
    <div className="page">
      <div className="page-inner friends-page">
        <header className="friends-head">
          <h1>Найзууд</h1>
          <form onSubmit={request} className="add-friend">
            <label htmlFor="friend-code" className="sr-only">Оюутны кодоор найз нэмэх</label>
            <input id="friend-code" className="input" placeholder="Оюутны код: B26FA1315" autoCapitalize="characters" autoComplete="off"
              value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <button className="btn btn-primary" disabled={!code.trim()}><UserPlus size={16} /> Хүсэлт илгээх</button>
          </form>
        </header>
        {status && <div className={`alert ${status.ok ? "alert-success" : "alert-error"}`} role={status.ok ? "status" : "alert"}>{status.text}</div>}

        {data && data.incoming.length > 0 && (
          <section aria-labelledby="fr-in">
            <h2 id="fr-in">Ирсэн хүсэлт <small>{data.incoming.length}</small></h2>
            <div className="people-grid">
              {data.incoming.map((f) => (
                <PersonCard key={f.id} person={f}>
                  <button className="btn btn-primary small" onClick={() => answer(f, true)}><Check size={14} /> Зөвшөөрөх</button>
                  <button className="btn btn-ghost small" onClick={() => answer(f, false)}>Татгалзах</button>
                </PersonCard>
              ))}
            </div>
          </section>
        )}

        <section aria-labelledby="fr-all">
          <h2 id="fr-all">Миний найзууд {data && <small>{data.friends.length}</small>}</h2>
          {data?.friends.length === 0 && (
            <div className="blank">
              <span className="blank-icon" aria-hidden="true"><Users size={24} /></span>
              <strong>Найз хараахан алга</strong>
              <p>Дээрх талбарт ангийнхаа хүний оюутны кодыг бичээд хүсэлт илгээгээрэй.</p>
            </div>
          )}
          <div className="people-grid">
            <PersonCard person={me} you />
            {data?.friends.map((f) => (
              <PersonCard key={f.id} person={f} onRemove={() => unfriend(f)}>
                <button className="btn btn-soft small" onClick={() => router.push(`/messages?with=${f.id}`)}><MessageCircle size={14} /> Чат бичих</button>
              </PersonCard>
            ))}
          </div>
        </section>

        {data && data.outgoing.length > 0 && (
          <section aria-labelledby="fr-out">
            <h2 id="fr-out">Илгээсэн хүсэлт <small>{data.outgoing.length}</small></h2>
            <div className="people-grid">
              {data.outgoing.map((f) => (
                <PersonCard key={f.id} person={f}>
                  <span className="pending"><Clock size={13} aria-hidden="true" /> Хүлээгдэж байна</span>
                  <button className="btn btn-ghost small" onClick={() => answer(f, false)}>Цуцлах</button>
                </PersonCard>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function PersonCard({ person, you, onRemove, children }: { person: PublicUser; you?: boolean; onRemove?: () => void; children?: React.ReactNode }) {
  return (
    <article className="person-card" data-you={you}>
      <div className="person-banner" style={{ "--hue": hueOf(person.username) } as React.CSSProperties}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {person.avatar && <img src={person.avatar} alt="" />}
      </div>
      {person.role === "teacher" && <span className="person-chip"><GraduationCap size={13} aria-hidden="true" /> Багш</span>}
      {you && <span className="person-chip you">Та</span>}
      {onRemove && <button className="icon-btn person-remove" onClick={onRemove} aria-label={`${person.username}-г найзаас хасах`}><X size={15} /></button>}
      <Avatar user={person} size={64} />
      <h3>{person.username}</h3>
      <p>{person.role === "teacher" ? "Багш" : "Оюутан"}</p>
      <p className="person-code">{person.student_code ?? "—"}</p>
      {children && <div className="person-actions">{children}</div>}
    </article>
  );
}
