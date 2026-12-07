"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Crown, Pencil, RotateCcw, ShieldCheck, Trash2, Trophy } from "lucide-react";
import Avatar from "../Avatar";
import Sandbox from "./Sandbox";
import { LeaderRows, type Row } from "./shared";
import { api } from "@/lib/client";

export type CommunityGame = {
  id: number; user_id: number; title: string; description: string; hue: number; published: number; plays: number;
  author: string; author_avatar: string; author_code: string | null; code?: string;
};
type Loaded = { game: CommunityGame & { code: string }; top: Row[]; best: number | null };

export default function CommunityPlayer({ id, me, onBack }: { id: number; me: { id: number; role: string }; onBack: () => void }) {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const [run, setRun] = useState(0);
  const [toast, setToast] = useState("");
  const lastScore = useRef(0);
  const counted = useRef(false); // count one play per visit, even when effects run twice in development

  useEffect(() => {
    const play = counted.current ? "" : "?play=1";
    counted.current = true;
    api<Loaded>(`/api/games/community/${id}${play}`).then(setData).catch((e) => setError(e.message));
  }, [id]);

  const onScore = useCallback(
    async (score: number) => {
      // One score per 1.5 s, so a game that reports in a loop does not flood the board.
      if (Date.now() - lastScore.current < 1500 || !data?.game.published) return;
      lastScore.current = Date.now();
      try {
        const r = await api<{ top: Row[]; best: number | null; record: boolean }>("/api/games", "POST", { game: `u:${id}`, score });
        setData((d) => (d ? { ...d, top: r.top, best: r.best } : d));
        setToast(r.record ? `Шинэ дээд амжилт: ${score}!` : `Оноо хадгалагдлаа: ${score}`);
      } catch (e) {
        setToast((e as Error).message);
      }
      setTimeout(() => setToast(""), 3500);
    },
    [data?.game.published, id],
  );

  async function remove() {
    if (!data || !window.confirm(`«${data.game.title}» тоглоомыг устгах уу? Оноонууд нь мөн устна.`)) return;
    await api(`/api/games/community/${id}`, "DELETE").then(onBack).catch((e) => setError(e.message));
  }

  if (error) {
    return (
      <div className="card game-intro">
        <p>{error}</p>
        <button className="btn btn-secondary" onClick={onBack}><ArrowLeft size={16} /> Буцах</button>
      </div>
    );
  }
  if (!data) return <div className="card game-intro"><p className="empty">Ачаалж байна…</p></div>;

  const { game } = data;
  const mine = game.user_id === me.id;
  return (
    <>
      <header className="game-top">
        <button className="btn btn-ghost small" onClick={onBack}><ArrowLeft size={16} /> Бүх тоглоом</button>
        <span className="game-title" style={{ "--hue": game.hue } as React.CSSProperties}>
          <span className="game-icon small" aria-hidden="true">{game.title.charAt(0).toUpperCase()}</span>
          <h1>{game.title}</h1>
          {!game.published && <span className="draft-chip">Ноорог</span>}
        </span>
        <span className="game-best"><Trophy size={14} aria-hidden="true" /> Дээд: {data.best ?? "—"}</span>
      </header>

      <div className="card player-card">
        <div className="player-meta">
          <Avatar user={{ username: game.author, avatar: game.author_avatar }} size={32} />
          <span>
            <strong>{game.author}</strong>
            <small>{game.author_code ?? ""} · {game.plays} удаа тоглосон</small>
          </span>
          <span className="player-actions">
            <button className="btn btn-ghost small" onClick={() => setRun((n) => n + 1)}><RotateCcw size={14} /> Дахин эхлүүлэх</button>
            {mine && <Link className="btn btn-soft small" href={`/games/make?id=${game.id}`}><Pencil size={14} /> Засах</Link>}
            {(mine || me.role === "teacher") && (
              <button className="btn btn-ghost small" onClick={remove} aria-label="Тоглоомыг устгах"><Trash2 size={14} /></button>
            )}
          </span>
        </div>
        {game.description && <p className="player-desc">{game.description}</p>}
        <div className="sandbox-wrap" style={{ "--hue": game.hue } as React.CSSProperties}>
          <Sandbox code={game.code} onScore={onScore} title={game.title} runKey={run} />
          {toast && <div className="sandbox-toast" role="status">{toast}</div>}
        </div>
        <p className="sandbox-note">
          <ShieldCheck size={14} aria-hidden="true" /> Оюутны бүтээсэн тоглоом. Тусгаарлагдсан орчинд ажилладаг тул таны бүртгэл, интернэтэд хандаж чадахгүй. Нууц үгээ хэзээ ч бүү оруулаарай.
        </p>
      </div>

      {game.published ? (
        <section className="card leaderboard" aria-labelledby="clb">
          <h2 id="clb"><Crown size={18} aria-hidden="true" /> Шилдэг тоглогчид</h2>
          {data.top.length === 0 ? <p className="empty">Одоогоор оноо алга. Эхнийх нь болоорой!</p> : <LeaderRows rows={data.top} />}
        </section>
      ) : (
        <p className="empty">Ноорог тул оноо хадгалагдахгүй. Нийтэлсний дараа бусад хүн тоглож, оноо нь хадгалагдана.</p>
      )}
    </>
  );
}
