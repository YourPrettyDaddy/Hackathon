"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowUp, Check, Copy, FileText, GraduationCap, ListChecks, RotateCcw, Square, Calculator } from "lucide-react";
import Loader from "./Loader";
import TypedMarkdown from "./TypedMarkdown";

type Msg = { id: string; role: "user" | "assistant"; content: string; error?: string; pending?: boolean };

const SUGGESTIONS = [
  { icon: FileText, q: "Бие даалтын ажлын захын зай, фонт, мөрийн зай ямар байх ёстой вэ?", hint: "ЭША формат" },
  { icon: Calculator, q: "Голч оноо (GPA) хэрхэн тооцдог вэ? 87 оноо ямар үнэлгээ вэ?", hint: "Дүнгийн систем" },
  { icon: ListChecks, q: "Миний хуваарь: Даваа 08:00-09:30 Математик MAT115 лекц 205 тоот, Лхагва 11:20-12:50 Бизнесийн үндэс BUS126 семинар 312 тоот. Календарьт оруулаад өгөөч.", hint: "Хуваарь оруулах" },
  { icon: GraduationCap, q: "Шалгалтын хуваариас миний хичээлүүдийн шалгалтыг олоод календарьт нэмээд өгөөч.", hint: "Шалгалт олох" },
];

export default function Chat({ username, initial }: { username: string; initial: Msg[] }) {
  const [messages, setMessages] = useState<Msg[]>(initial);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const stickRef = useRef(true);

  // "New chat" from the sidebar while already on /chat
  useEffect(() => {
    const reset = () => {
      abortRef.current?.abort();
      setMessages([]);
      setInput("");
      taRef.current?.focus();
    };
    window.addEventListener("ufe:new-chat", reset);
    return () => window.removeEventListener("ufe:new-chat", reset);
  }, []);

  useEffect(() => {
    // Pre-filled question from a document page ("Энэ баримтын талаар асуух").
    try {
      const pre = sessionStorage.getItem("ufe:prefill");
      if (pre) {
        sessionStorage.removeItem("ufe:prefill");
        setInput(pre);
        requestAnimationFrame(autosize);
      }
    } catch {}
    taRef.current?.focus();
  }, []);

  // Auto-scroll only while the user is near the bottom.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  function onScroll() {
    const el = scrollRef.current;
    if (el) stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  }

  function autosize() {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 220) + "px";
  }

  async function send(text: string) {
    const question = text.trim();
    if (!question || streaming) return;
    const uid = `u${Date.now()}`;
    const aid = `a${Date.now()}`;
    setMessages((m) => [...m, { id: uid, role: "user", content: question }, { id: aid, role: "assistant", content: "", pending: true }]);
    setInput("");
    requestAnimationFrame(autosize);
    stickRef.current = true;
    setStreaming(true);

    const ac = new AbortController();
    abortRef.current = ac;
    const patch = (fn: (m: Msg) => Msg) => setMessages((all) => all.map((m) => (m.id === aid ? fn(m) : m)));

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: question }),
        signal: ac.signal,
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) window.location.href = "/login";
        throw new Error(data.error || "Алдаа гарлаа.");
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        const [body, err] = acc.split("\n\n[[error]]");
        // "[[final]]" carries the answer with the agent's calendar actions resolved; until then hide raw action blocks.
        const [draft, final] = body.split("\n\n[[final]]");
        const content = final ?? draft.replace(/```action[\s\S]*?(```|$)/g, "").trimEnd();
        patch((m) => ({ ...m, content, pending: !content && !err, error: err }));
        if (final) window.dispatchEvent(new Event("hub:calendar-changed"));
      }
      patch((m) => ({ ...m, pending: false }));
    } catch (e) {
      if (ac.signal.aborted) {
        patch((m) => ({ ...m, pending: false }));
      } else {
        patch((m) => ({ ...m, pending: false, error: e instanceof Error ? e.message : "Алдаа гарлаа." }));
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
      taRef.current?.focus();
    }
  }

  function retry(aid: string) {
    const idx = messages.findIndex((m) => m.id === aid);
    const q = messages[idx - 1];
    if (!q || q.role !== "user") return;
    setMessages((all) => all.filter((m) => m.id !== aid && m.id !== q.id));
    send(q.content);
  }

  async function copy(m: Msg) {
    try {
      await navigator.clipboard.writeText(m.content);
      setCopied(m.id);
      setTimeout(() => setCopied(null), 1600);
    } catch {}
  }

  const empty = messages.length === 0;
  const firstName = username.split(/[.\s]/).filter(Boolean).pop() || username;

  return (
    <section className="chat" aria-label="AI туслахтай чатлах">
      <div className="chat-scroll" ref={scrollRef} onScroll={onScroll}>
        <div className="chat-col">
          {empty ? (
            <div className="welcome">
              <img className="brand-mark brand-mark-img" src="/brand/ufeed-mark.png" alt="" aria-hidden="true" />
              <h1>Сайн байна уу, {firstName}?</h1>
              <p>Журам, дүн, бие даалтын форматын талаар асуу — эсвэл хуваариа бичээд календарьт оруулуул.</p>
              <div className="suggestions">
                {SUGGESTIONS.map(({ icon: Icon, q, hint }) => (
                  <button key={q} className="suggestion" onClick={() => send(q)}>
                    <Icon size={18} />
                    <span>
                      {q}
                      <small>{hint}</small>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div aria-live="polite" aria-busy={streaming}>
              {messages.map((m) =>
                m.role === "user" ? (
                  <div key={m.id} className="msg msg-user">
                    <div className="bubble">{m.content}</div>
                  </div>
                ) : (
                  <div key={m.id} className="msg msg-ai">
                    <img className="brand-mark brand-mark-img" src="/brand/ufeed-mark.png" alt="" aria-hidden="true" />
                    <div style={{ minWidth: 0 }}>
                      {m.pending ? (
                        <div className="loader-inline"><Loader size={64} label="Хариулт бичиж байна…" /></div>
                      ) : (
                        m.content && <TypedMarkdown text={m.content} live={streaming && m === messages[messages.length - 1]} />
                      )}
                      {m.error && (
                        <div className="alert alert-error msg-error" role="alert">
                          <AlertCircle size={16} />
                          <span style={{ flex: 1 }}>{m.error}</span>
                          <button className="btn btn-ghost" style={{ minHeight: 28, padding: "0 8px" }} onClick={() => retry(m.id)}>
                            <RotateCcw size={14} /> Дахин
                          </button>
                        </div>
                      )}
                      {!m.pending && m.content && !(streaming && m === messages[messages.length - 1]) && (
                        <div className="msg-tools">
                          <button className="icon-btn" onClick={() => copy(m)} aria-label="Хуулах" title="Хуулах">
                            {copied === m.id ? <Check size={16} /> : <Copy size={16} />}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              )}
            </div>
          )}
        </div>
      </div>

      <div className="composer-wrap">
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <label htmlFor="chat-input" className="sr-only">Асуултаа бичих</label>
          <textarea
            id="chat-input"
            ref={taRef}
            rows={1}
            value={input}
            maxLength={4000}
            placeholder="Асуух эсвэл хуваариа бичээд оруулуулах…"
            onChange={(e) => {
              setInput(e.target.value);
              autosize();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(input);
              }
            }}
          />
          {streaming ? (
            <button type="button" className="send-btn stop" onClick={() => abortRef.current?.abort()} aria-label="Зогсоох">
              <Square size={14} fill="currentColor" />
            </button>
          ) : (
            <button type="submit" className="send-btn" disabled={!input.trim()} aria-label="Илгээх">
              <ArrowUp size={19} />
            </button>
          )}
        </form>
        <p className="disclaimer">AI алдаа гаргаж болно. Чухал шийдвэрийн өмнө «Журам» цэс эсвэл сургалтын албанаас шалгаарай.</p>
      </div>
    </section>
  );
}
