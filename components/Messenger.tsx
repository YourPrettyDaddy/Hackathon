"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowUp, Check, Eraser, Flame, Hourglass, Lock, LogOut, MessagesSquare, Trash2, UserMinus, UserPlus, Users, X } from "lucide-react";
import Avatar from "./Avatar";
import ProfileLink from "./ProfileLink";
import Loader from "./Loader";
import { useConfirm } from "./ConfirmDialog";
import { api, clock, type PublicUser } from "@/lib/client";
import { decryptText, e2eAvailable, encryptText, hasIdentity, newChatKey, openChatKey, unlockIdentity, wrapChatKey } from "@/lib/e2e";
import { useSuccessToast } from "@/lib/toast";

type Member = PublicUser & { pubkey: string | null; pending?: number | boolean };
type Friend = Member & { friendship_id: number };
type Chat = { id: number; is_group: number; name: string; created_by: number | null; enc_key: string; last_id: number | null; last_at: string | null; unread: number; members: Member[]; wrapper: { id: number; pubkey: string } | null; streak: { days: number; atRisk: boolean } | null };
type Msg = { id: number; sender_id: number; text: string; created_at: string };
type Friends = { friends: Friend[]; incoming: Friend[]; outgoing: Friend[] };

export default function Messenger({ me }: { me: PublicUser }) {
  const [unlocked, setUnlocked] = useState<boolean | null>(null);
  const [myPub, setMyPub] = useState<string | null>(null);
  const [tab, setTab] = useState<"chats" | "friends">("chats");
  const [groupReq, setGroupReq] = useState(0);
  const [chats, setChats] = useState<Chat[] | null>(null);
  const [friends, setFriends] = useState<Friends>({ friends: [], incoming: [], outgoing: [] });
  const [activeId, setActiveId] = useState<number | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setUnlocked(e2eAvailable() && hasIdentity(me.id));
    api("/api/keys").then((k) => setMyPub(k.pubkey)).catch(() => {});
  }, [me.id]);

  const loadChats = useCallback(() => api<{ chats: Chat[] }>("/api/chats").then((d) => setChats(d.chats)).catch(() => {}), []);
  const loadFriends = useCallback(() => api<Friends>("/api/friends").then(setFriends).catch(() => {}), []);
  useEffect(() => {
    if (!unlocked) return;
    loadChats();
    loadFriends();
    const a = setInterval(loadChats, 4000);
    const b = setInterval(loadFriends, 9000);
    return () => {
      clearInterval(a);
      clearInterval(b);
    };
  }, [unlocked, loadChats, loadFriends]);

  const active = chats?.find((c) => c.id === activeId) ?? null;

  // Deliver the chat key to members who were added before they had a key pair and have one now.
  const delivered = useRef(new Set<string>());
  useEffect(() => {
    if (!chats) return;
    for (const c of chats) {
      if (!c.enc_key) continue;
      for (const m of c.members) {
        const tag = `${c.id}:${m.id}`;
        if (!m.pending || !m.pubkey || m.id === me.id || delivered.current.has(tag)) continue;
        delivered.current.add(tag);
        const pubOf = (uid: number) => memberPub(c, uid);
        openChatKey(c.enc_key, pubOf)
          .then(async ({ raw }) => api(`/api/chats/${c.id}`, "PUT", { userId: m.id, encKey: await wrapChatKey(raw, m.pubkey!, me.id) }))
          .catch(() => delivered.current.delete(tag));
      }
    }
  }, [chats, me.id]);

  /** Open the direct chat with a friend, creating it (and its key) on first use. */
  async function openDirect(f: Friend) {
    setNotice("");
    const existing = chats?.find((c) => !c.is_group && c.members.some((m) => m.id === f.id));
    if (existing) {
      setTab("chats");
      return setActiveId(existing.id);
    }
    try {
      const id = await createChat([f], "");
      await loadChats();
      setTab("chats");
      setActiveId(id);
    } catch (e) {
      setNotice((e as Error).message);
    }
  }

  async function createChat(members: Member[], name: string) {
    if (!myPub) throw new Error("Шифрлэлтийн түлхүүр бэлэн биш байна. Хуудсаа дахин ачаална уу.");
    const raw = newChatKey();
    const keys: Record<number, string> = { [me.id]: await wrapChatKey(raw, myPub, me.id) };
    // A friend without a key pair yet gets theirs delivered automatically once they create it.
    for (const m of members) keys[m.id] = m.pubkey ? await wrapChatKey(raw, m.pubkey, me.id) : "";
    const { id } = await api<{ id: number }>("/api/chats", "POST", { memberIds: members.map((m) => m.id), name, isGroup: members.length > 1, keys });
    return id;
  }

  // Arriving from the Friends page or search with ?with=<userId>: open that direct chat once.
  const wanted = useRef<number | null>(null);
  useEffect(() => {
    wanted.current = Number(new URLSearchParams(window.location.search).get("with")) || null;
  }, []);
  useEffect(() => {
    if (!wanted.current || !chats || !myPub) return;
    const friend = friends.friends.find((f) => f.id === wanted.current);
    if (!friend) return;
    wanted.current = null;
    window.history.replaceState(null, "", "/messages");
    openDirect(friend);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chats, friends, myPub]);

  if (unlocked === null) return <Loader page />;
  if (!unlocked) return <Unlock onDone={() => { setUnlocked(true); api("/api/keys").then((k) => setMyPub(k.pubkey)); }} />;

  return (
    <div className="messenger" data-open={active ? "thread" : "list"}>
      <aside className="m-list" aria-label="Чат, найзууд">
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === "chats"} onClick={() => setTab("chats")}>Чатууд</button>
          <button role="tab" aria-selected={tab === "friends"} onClick={() => setTab("friends")}>
            Найзууд{friends.incoming.length > 0 && <span className="badge">{friends.incoming.length}</span>}
          </button>
        </div>
        {notice && <div className="alert alert-error" role="alert" style={{ margin: "0 12px 8px" }}>{notice}</div>}

        {tab === "chats" ? (
          <div className="m-scroll">
            <div className="m-list-actions">
              <button className="btn btn-ghost small" onClick={() => { setTab("friends"); setGroupReq((n) => n + 1); }}>
                <Users size={15} /> Бүлэг үүсгэх
              </button>
            </div>
            {chats?.length === 0 && (
              <div className="empty">
                Чат алга. «Найзууд» хэсгээс оюутны кодоор найзаа нэмээд бичиж эхлээрэй.
              </div>
            )}
            {chats?.map((c) => {
              const other = c.members.find((m) => m.id !== me.id);
              const title = c.is_group ? c.name : other?.username ?? "Чат";
              return (
                <button key={c.id} className="m-item" aria-current={c.id === activeId} onClick={() => setActiveId(c.id)}>
                  {c.is_group ? <span className="avatar group-avatar" aria-hidden="true"><Users size={17} /></span> : <Avatar user={other ?? { username: "?" }} size={40} />}
                  <span className="m-item-text">
                    <strong>{title}</strong>
                    <small>{c.is_group ? `${c.members.length} гишүүн` : other?.student_code ?? ""}</small>
                  </span>
                  <Streak streak={c.streak} />
                  {c.unread > 0 && <span className="badge">{c.unread}</span>}
                </button>
              );
            })}
          </div>
        ) : (
          <FriendsPane friends={friends} reload={loadFriends} openDirect={openDirect} groupReq={groupReq}
            createGroup={async (members, name) => { const id = await createChat(members, name); await loadChats(); setTab("chats"); setActiveId(id); }} />
        )}
      </aside>

      <section className="m-thread" aria-label="Мессежүүд">
        {active ? (
          <Thread key={active.id} chat={active} me={me} friends={friends.friends} back={() => setActiveId(null)}
            onChanged={() => { loadChats(); }} onLeft={() => { setActiveId(null); loadChats(); }} />
        ) : (
          <div className="m-blank">
            <MessagesSquare size={30} aria-hidden="true" />
            <p>Чат сонгоно уу</p>
            <small><Lock size={13} aria-hidden="true" /> Мессежүүд төхөөрөмж дээр тань шифрлэгддэг — сервер уншиж чадахгүй.</small>
          </div>
        )}
      </section>
    </div>
  );
}

/** Shown when this browser doesn't hold the private key yet (new device, cleared storage). */
function Unlock({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await unlockIdentity(password);
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="page">
      <div className="page-inner" style={{ maxWidth: 460 }}>
        <header className="page-head">
          <h1>Чатаа нээх</h1>
          <p>Мессежүүд тань шифрлэгдсэн. Энэ төхөөрөмж дээр уншихын тулд нууц үгээ нэг удаа оруулна уу.</p>
        </header>
        <form className="card" onSubmit={submit}>
          <div className="field">
            <label className="label" htmlFor="unlock-pw">Нууц үг</label>
            <input id="unlock-pw" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
            {error && <span className="error-text" role="alert">{error}</span>}
          </div>
          <div className="form-actions">
            <button className="btn btn-primary" disabled={busy || !password}>
              {busy && <span className="spinner" aria-hidden="true" />} <Lock size={16} /> Нээх
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function FriendsPane({ friends, reload, openDirect, createGroup, groupReq }: {
  friends: Friends; reload: () => void; openDirect: (f: Friend) => void; groupReq: number;
  createGroup: (members: Friend[], name: string) => Promise<void>;
}) {
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  useSuccessToast(status, () => setStatus(null));
  const [grouping, setGrouping] = useState(false);
  // «Бүлэг үүсгэх» pressed on the Чатууд tab.
  useEffect(() => {
    if (groupReq) setGrouping(true);
  }, [groupReq]);
  const [picked, setPicked] = useState<number[]>([]);
  const [groupName, setGroupName] = useState("");

  async function request(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await api<{ username: string; accepted?: boolean }>("/api/friends", "POST", { code });
      setStatus({ ok: true, text: r.accepted ? `${r.username} таны найз боллоо.` : `${r.username}-д хүсэлт илгээлээ.` });
      setCode("");
      reload();
    } catch (err) {
      setStatus({ ok: false, text: (err as Error).message });
    }
  }
  const answer = async (f: Friend, accept: boolean) => {
    await api("/api/friends", accept ? "PATCH" : "DELETE", { id: f.friendship_id }).catch(() => {});
    reload();
  };
  async function makeGroup(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createGroup(friends.friends.filter((f) => picked.includes(f.id)), groupName);
      setGrouping(false);
      setPicked([]);
      setGroupName("");
    } catch (err) {
      setStatus({ ok: false, text: (err as Error).message });
    }
  }

  return (
    <div className="m-scroll friends">
      <form onSubmit={request} className="friend-add">
        <label className="label" htmlFor="friend-code">Оюутны кодоор найз нэмэх</label>
        <div className="row">
          <input id="friend-code" className="input" placeholder="B26FA1315" autoCapitalize="characters" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          <button className="btn btn-primary" disabled={!code.trim()}><UserPlus size={16} /> Нэмэх</button>
        </div>
        {status && !status.ok && <span className="error-text" role="alert">{status.text}</span>}
      </form>

      {friends.incoming.length > 0 && (
        <>
          <h3>Ирсэн хүсэлт</h3>
          {friends.incoming.map((f) => (
            <div key={f.id} className="m-item static">
              <Avatar user={f} size={40} />
              <span className="m-item-text"><strong>{f.username}</strong><small>{f.student_code}</small></span>
              <button className="icon-btn accept" onClick={() => answer(f, true)} aria-label={`${f.username}-г зөвшөөрөх`}><Check size={18} /></button>
              <button className="icon-btn" onClick={() => answer(f, false)} aria-label={`${f.username}-г татгалзах`}><X size={18} /></button>
            </div>
          ))}
        </>
      )}

      <h3>
        Найзууд ({friends.friends.length})
        {friends.friends.length > 1 && !grouping && (
          <button className="btn btn-ghost small" onClick={() => setGrouping(true)}><Users size={15} /> Бүлэг үүсгэх</button>
        )}
      </h3>
      {grouping && (
        <form className="group-form" onSubmit={makeGroup}>
          <label className="label" htmlFor="group-name">Бүлгийн нэр</label>
          <input id="group-name" className="input" placeholder="Жишээ: ISMD 1А" maxLength={60} value={groupName} onChange={(e) => setGroupName(e.target.value)} />
          <span className="help">Доорх жагсаалтаас гишүүдээ сонгоно уу ({picked.length} сонгосон).</span>
          <div className="row">
            <button className="btn btn-primary" disabled={picked.length < 2 || !groupName.trim()}>Үүсгэх</button>
            <button type="button" className="btn btn-ghost" onClick={() => { setGrouping(false); setPicked([]); }}>Болих</button>
          </div>
        </form>
      )}
      {friends.friends.length === 0 && <div className="empty">Найз алга. Дээрх талбарт найзынхаа оюутны кодыг бичээрэй.</div>}
      {friends.friends.map((f) =>
        grouping ? (
          <label key={f.id} className="m-item">
            <input type="checkbox" checked={picked.includes(f.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, f.id] : p.filter((x) => x !== f.id)))} />
            <Avatar user={f} size={36} />
            <span className="m-item-text"><strong>{f.username}</strong><small>{f.student_code}</small></span>
          </label>
        ) : (
          <button key={f.id} className="m-item" onClick={() => openDirect(f)}>
            <Avatar user={f} size={40} />
            <span className="m-item-text"><strong>{f.username}</strong><small>{f.student_code ?? (f.role === "teacher" ? "Багш" : "")}</small></span>
          </button>
        )
      )}
      {friends.outgoing.length > 0 && (
        <>
          <h3>Илгээсэн хүсэлт</h3>
          {friends.outgoing.map((f) => (
            <div key={f.id} className="m-item static">
              <Avatar user={f} size={36} />
              <span className="m-item-text"><strong>{f.username}</strong><small>Хүлээгдэж байна</small></span>
              <button className="icon-btn" onClick={() => answer(f, false)} aria-label="Хүсэлтийг цуцлах"><X size={18} /></button>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function Thread({ chat, me, friends, back, onChanged, onLeft }: {
  chat: Chat; me: PublicUser; friends: Friend[]; back: () => void; onChanged: () => void; onLeft: () => void;
}) {
  const [messages, setMessages] = useState<Msg[] | null>(null);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [menu, setMenu] = useState<"" | "add" | "info">("");
  const [dialog, ask] = useConfirm();

  // A message drafted in the «Ур чадвар» chat preview waits for this person in sessionStorage:
  // put it in the box once, still unsent, so it goes out encrypted like any other message.
  useEffect(() => {
    if (chat.is_group) return;
    const other = chat.members.find((m) => m.id !== me.id);
    const key = other && `hub:draft:${other.id}`;
    const draft = key && sessionStorage.getItem(key);
    if (!key || !draft) return;
    sessionStorage.removeItem(key);
    setInput(draft);
  }, [chat.id, chat.is_group, chat.members, me.id]);
  const cache = useRef(new Map<number, string>());
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastCount = useRef(0);
  const [typing, setTyping] = useState<number[]>([]);
  const lastPing = useRef(0);

  const pubOf = useCallback((id: number) => memberPub(chat, id), [chat]);
  const key = useCallback(() => openChatKey(chat.enc_key, pubOf), [chat.enc_key, pubOf]);

  const load = useCallback(async () => {
    if (!chat.enc_key) {
      // Added before we had a key pair: the key arrives once a member opens Messages. Not an error.
      setMessages([]);
      setError("");
      return;
    }
    try {
      const { key: k } = await key();
      const { messages: rows, typing: who } = await api<{ messages: { id: number; sender_id: number; iv: string; ct: string; created_at: string }[]; typing?: number[] }>(`/api/chats/${chat.id}`);
      setTyping(who ?? []);
      const out: Msg[] = [];
      for (const r of rows) {
        let text = cache.current.get(r.id);
        if (text === undefined) {
          text = await decryptText(k, r.iv, r.ct).catch(() => "⟨Тайлж чадсангүй⟩");
          cache.current.set(r.id, text);
        }
        out.push({ id: r.id, sender_id: r.sender_id, text, created_at: r.created_at });
      }
      setMessages(out);
      setError("");
    } catch {
      setError("Энэ чатын түлхүүрийг нээж чадсангүй.");
    }
  }, [chat.id, key]);

  useEffect(() => {
    load();
    const t = setInterval(load, 2500);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    const n = messages?.length ?? 0;
    if (n !== lastCount.current && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    lastCount.current = n;
  }, [messages]);

  // Keep the typing bubble in view when it appears — unless the reader has scrolled up.
  useEffect(() => {
    const el = scrollRef.current;
    if (typing.length && el && el.scrollHeight - el.scrollTop - el.clientHeight < 120) el.scrollTop = el.scrollHeight;
  }, [typing.length]);

  /** Tell the others I'm typing — at most every 2.5 s while text changes; stop when the box is emptied. */
  function typed(v: string) {
    setInput(v);
    const now = Date.now();
    if (!v.trim()) {
      if (lastPing.current) api(`/api/chats/${chat.id}/typing`, "POST", { typing: false }).catch(() => {});
      lastPing.current = 0;
    } else if (now - lastPing.current > 2500) {
      lastPing.current = now;
      api(`/api/chats/${chat.id}/typing`, "POST", { typing: true }).catch(() => {});
    }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    setInput("");
    lastPing.current = 0;
    try {
      const { key: k } = await key();
      await api(`/api/chats/${chat.id}`, "POST", await encryptText(k, text));
      await load();
    } catch (err) {
      setError((err as Error).message);
      setInput(text);
    }
  }

  async function clearHistory() {
    if (!(await ask({ title: "Чатын түүхийг устгах уу?", body: "Мессежүүд зөвхөн танд устгагдана. Бусад гишүүдэд хэвээр үлдэнэ.", confirm: "Устгах" }))) return;
    await api(`/api/chats/${chat.id}`, "DELETE", { scope: "history" }).catch(() => {});
    cache.current.clear();
    load();
  }
  async function removeMessage(id: number) {
    await api(`/api/chats/${chat.id}`, "DELETE", { scope: "message", messageId: id }).catch(() => {});
    load();
  }
  async function leave() {
    const ok = await ask(chat.is_group
      ? { title: "Бүлгээс гарах уу?", body: "Бусад гишүүд бүлэгтээ үлдэнэ. Дахин орохын тулд гишүүн тань таныг нэмэх хэрэгтэй.", confirm: "Гарах" }
      : { title: "Чатыг устгах уу?", body: "Чат зөвхөн таны жагсаалтаас устна. Нөгөө хүнд хэвээр үлдэх бөгөөд тэр дахин бичвэл шинэ мессежүүд нь танд харагдана.", confirm: "Устгах" });
    if (!ok) return;
    await api(`/api/chats/${chat.id}`, "DELETE", { scope: "leave" }).catch(() => {});
    onLeft();
  }
  const isAdmin = chat.is_group === 1 && chat.created_by === me.id;
  const infoCloseRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (menu !== "info") return;
    infoCloseRef.current?.focus();
    // Esc closes the panel — unless a confirm dialog is open on top of it.
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector('[role="alertdialog"]') && setMenu("");
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);
  async function kick(m: Member) {
    if (!(await ask({ title: `${m.username}-г бүлгээс хасах уу?`, body: "Тэр энэ бүлгийн мессежийг цаашид харахгүй. Дахин нэмж болно.", confirm: "Хасах" }))) return;
    try {
      await api(`/api/chats/${chat.id}`, "DELETE", { scope: "kick", userId: m.id });
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function addMember(f: Friend) {
    try {
      const { raw } = await key();
      await api(`/api/chats/${chat.id}`, "PATCH", { userId: f.id, encKey: f.pubkey ? await wrapChatKey(raw, f.pubkey, me.id) : "" });
      setMenu((m) => (m === "add" ? "" : m)); // the members dialog stays open
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const other = chat.members.find((m) => m.id !== me.id);
  const title = chat.is_group ? chat.name : other?.username ?? "Чат";
  const nameOf = useMemo(() => new Map(chat.members.map((m) => [m.id, m.username])), [chat.members]);
  const addable = friends.filter((f) => !chat.members.some((m) => m.id === f.id));

  return (
    <>
      <header className="m-head">
        <button className="icon-btn m-back" onClick={back} aria-label="Чатын жагсаалт руу буцах"><ArrowLeft size={20} /></button>
        {chat.is_group ? (
          <button className="m-head-info" onClick={() => setMenu(menu === "info" ? "" : "info")} aria-expanded={menu === "info"} aria-label={`${title} — бүлгийн мэдээлэл`}>
            <span className="avatar group-avatar" aria-hidden="true"><Users size={17} /></span>
            <span className="m-head-text">
              <strong>{title}</strong>
              <small><Lock size={12} aria-hidden="true" /> {chat.members.length} гишүүн · {chat.members.map((m) => m.username).join(", ")}</small>
            </span>
          </button>
        ) : (
          <>
            {other ? <ProfileLink id={other.id}><Avatar user={other} size={38} /></ProfileLink> : <Avatar user={{ username: "?" }} size={38} />}
            <div className="m-head-text">
              {other ? <ProfileLink id={other.id}><strong>{title}</strong></ProfileLink> : <strong>{title}</strong>}
              <small><Lock size={12} aria-hidden="true" /> Шифрлэгдсэн <Streak streak={chat.streak} long /></small>
            </div>
          </>
        )}
        {chat.is_group === 1 && addable.length > 0 && (
          <button className="icon-btn" onClick={() => setMenu(menu === "add" ? "" : "add")} aria-label="Гишүүн нэмэх" aria-expanded={menu === "add"} title="Гишүүн нэмэх"><UserPlus size={18} /></button>
        )}
        <button className="icon-btn" onClick={clearHistory} aria-label="Чатын түүхийг устгах" title="Түүх устгах"><Eraser size={18} /></button>
        <button className="icon-btn" onClick={leave} aria-label={chat.is_group ? "Бүлгээс гарах" : "Чатыг устгах"} title={chat.is_group ? "Бүлгээс гарах" : "Чатыг устгах"}><LogOut size={18} /></button>
      </header>

      {menu === "info" && chat.is_group === 1 && (
        <div className="dialog-scrim" onClick={() => setMenu("")}>
          <div className="dialog m-info" role="dialog" aria-modal="true" aria-labelledby="ginfo-h" onClick={(e) => e.stopPropagation()}>
            <header className="m-info-head">
              <span className="avatar group-avatar" aria-hidden="true"><Users size={18} /></span>
              <span className="m-item-text"><strong id="ginfo-h">{title}</strong><small>{chat.members.length} гишүүн</small></span>
              <button ref={infoCloseRef} className="icon-btn" onClick={() => setMenu("")} aria-label="Хаах"><X size={18} /></button>
            </header>
            <h3>Гишүүд ({chat.members.length})</h3>
            <ul>
              {chat.members.map((m) => (
                <li key={m.id}>
                  <ProfileLink id={m.id}><Avatar user={m} size={36} /></ProfileLink>
                  <span className="m-item-text">
                    <ProfileLink id={m.id}><strong>{m.username}</strong></ProfileLink>
                    <small>{m.role === "teacher" ? "Багш" : m.student_code ?? ""}</small>
                  </span>
                  {m.id === chat.created_by && <span className="tag">Админ</span>}
                  {m.id === me.id && <span className="tag" data-tone="blue">Та</span>}
                  {isAdmin && m.id !== me.id && (
                    <button className="icon-btn" onClick={() => kick(m)} aria-label={`${m.username}-г бүлгээс хасах`} title="Бүлгээс хасах"><UserMinus size={16} /></button>
                  )}
                </li>
              ))}
            </ul>
            {addable.length > 0 && (
              <div className="chips">
                <span className="chips-label">Найзаа нэмэх:</span>
                {addable.map((f) => <button key={f.id} className="chip" onClick={() => addMember(f)}><UserPlus size={13} /> {f.username}</button>)}
              </div>
            )}
            <div className="m-info-foot">
              <span className="help"><Lock size={12} aria-hidden="true" /> Мессежүүд шифрлэгдсэн.{isAdmin ? " Та энэ бүлгийн админ." : ""}</span>
              <button className="btn btn-danger small" onClick={leave}><LogOut size={15} /> Бүлгээс гарах</button>
            </div>
          </div>
        </div>
      )}

      {menu === "add" && (
        <div className="chips m-add">
          <span className="chips-label">Нэмэх:</span>
          {addable.map((f) => <button key={f.id} className="chip" onClick={() => addMember(f)}>{f.username}</button>)}
        </div>
      )}

      <div className="m-messages" ref={scrollRef} aria-live="polite">
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        {!chat.enc_key && (
          <div className="alert alert-info" role="status">
            <Lock size={16} aria-hidden="true" />
            <span>Шифрлэлтийн түлхүүр удахгүй ирнэ. Найз тань UFE Hub-ийн чатыг нээмэгц автоматаар хүлээж авах бөгөөд өмнө бичсэн бүх мессеж харагдана.</span>
          </div>
        )}
        {messages?.length === 0 && !error && chat.enc_key && <div className="empty">Мессеж алга. Анхны мессежээ бичээрэй.</div>}
        {messages?.map((m, i) => {
          const mine = m.sender_id === me.id;
          const showName = chat.is_group === 1 && !mine && messages[i - 1]?.sender_id !== m.sender_id;
          return (
            <div key={m.id} className="bubble-row" data-mine={mine}>
              {mine && <button className="icon-btn bubble-del" onClick={() => removeMessage(m.id)} aria-label="Мессеж устгах" title="Устгах"><Trash2 size={14} /></button>}
              <div className="m-bubble">
                {showName && <ProfileLink id={m.sender_id} className="m-sender">{nameOf.get(m.sender_id) ?? "Гишүүн"}</ProfileLink>}
                {m.text}
                <time>{clock(m.created_at)}</time>
              </div>
            </div>
          );
        })}
        {typing.length > 0 && (
          <div className="bubble-row typing-row" role="status">
            <div className="m-bubble">
              {chat.is_group === 1 && <span className="m-sender">{typing.map((u) => nameOf.get(u) ?? "Гишүүн").join(", ")}</span>}
              <span className="typing" aria-label={`${typing.map((u) => nameOf.get(u) ?? "Гишүүн").join(", ")} бичиж байна`}><span /><span /><span /></span>
            </div>
          </div>
        )}
      </div>

      <form className="m-compose" onSubmit={send}>
        <label htmlFor="m-input" className="sr-only">Мессеж бичих</label>
        <input id="m-input" className="input" placeholder="Мессеж бичих…" maxLength={4000} autoComplete="off" value={input} onChange={(e) => typed(e.target.value)} />
        <button className="send-btn" disabled={!input.trim()} aria-label="Илгээх"><ArrowUp size={19} /></button>
      </form>
      {dialog}
    </>
  );
}

/** 🔥 chat streak: both of you wrote every day. Shown from 2 days; ⏳ when today still needs a message from someone. */
function Streak({ streak, long }: { streak: Chat["streak"]; long?: boolean }) {
  if (!streak || streak.days < 2) return null;
  const tip = `${streak.days} өдөр дараалан бие биедээ бичсэн${streak.atRisk ? " — өнөөдөр хоёулаа бичихгүй бол streak тасарна" : ""}`;
  return (
    <span className="streak" data-risk={streak.atRisk} title={tip} aria-label={tip}>
      <Flame size={long ? 12 : 14} aria-hidden="true" />{streak.days}{long ? " өдөр" : ""}
      {streak.atRisk && <Hourglass size={long ? 11 : 12} aria-hidden="true" className="streak-risk" />}
    </span>
  );
}

/** Public key of whoever wrapped a chat-key copy: a current member, or the wrapper who has since left. */
function memberPub(c: Chat, uid: number) {
  return c.members.find((m) => m.id === uid)?.pubkey ?? (c.wrapper?.id === uid ? c.wrapper.pubkey : undefined) ?? undefined;
}
