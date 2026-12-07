"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Brain, Calculator, Code2, Crown, Music, Plus, Puzzle, Trophy, Users, type LucideIcon } from "lucide-react";
import Avatar from "./Avatar";
import CommunityPlayer, { type CommunityGame } from "./games/CommunityPlayer";
import { LeaderRows, type Row } from "./games/shared";
import SongGame from "./games/SongGame";
import MemoryGame from "./games/MemoryGame";
import QuizGame from "./games/QuizGame";
import MathGame from "./games/MathGame";
import { api } from "@/lib/client";

type GameId = "song" | "memory" | "quiz" | "math";
type Board = { best: Partial<Record<GameId, number>>; boards: Record<GameId, Row[]>; record?: boolean };
export type FinishProps = { onFinish: (score: number) => Promise<{ record: boolean } | null> };

const GAMES: { id: GameId; name: string; desc: string; icon: LucideIcon; hue: number; Play: (p: FinishProps) => React.ReactNode }[] = [
  { id: "song", name: "Дууг таа", desc: "Аяыг сонсоод аль дуу болохыг тааварла. 8 үе.", icon: Music, hue: 280, Play: SongGame },
  { id: "quiz", name: "СЭЗИС сорил", desc: "Журам, ЭША форматын 10 асуулт. Хурдан хариулбал нэмэлт оноо.", icon: Brain, hue: 222, Play: QuizGame },
  { id: "memory", name: "Хос олох", desc: "Хөзрөө эргүүлж бүх хосыг ол. Цөөн нүүдэл — их оноо.", icon: Puzzle, hue: 152, Play: MemoryGame },
  { id: "math", name: "Хурдан тоолол", desc: "60 секундэд аль болох олон бодлого бод.", icon: Calculator, hue: 28, Play: MathGame },
];

export default function Games({ me }: { me: { id: number; role: string } }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const playParam = params.get("play") ?? "";
  const playing = GAMES.find((g) => g.id === playParam);
  const communityId = /^u\d+$/.test(playParam) ? Number(playParam.slice(1)) : null;
  const [board, setBoard] = useState<Board | null>(null);
  const [community, setCommunity] = useState<CommunityGame[] | null>(null);
  const [tab, setTab] = useState<GameId>("song");

  const load = useCallback(() => {
    api<Board>("/api/games").then(setBoard).catch(() => {});
    api<{ games: CommunityGame[] }>("/api/games/community").then((r) => setCommunity(r.games)).catch(() => {});
  }, []);
  // Reload on every return to the list, so scores and new student games show up.
  useEffect(() => {
    if (!playParam || !board) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, playParam]);

  const open = (id?: string) => router.push(id ? `${pathname}?play=${id}` : pathname);

  const finish = useCallback(
    async (score: number) => {
      if (!playing) return null;
      try {
        const next = await api<Board>("/api/games", "POST", { game: playing.id, score });
        setBoard(next);
        setTab(playing.id);
        return { record: !!next.record };
      } catch {
        return null;
      }
    },
    [playing],
  );

  if (communityId) {
    return (
      <div className="page">
        <div className="page-inner games-page">
          <CommunityPlayer key={communityId} id={communityId} me={me} onBack={() => open()} />
        </div>
      </div>
    );
  }

  if (playing) {
    const { Play, icon: Icon, name, hue, id } = playing;
    return (
      <div className="page">
        <div className="page-inner games-page">
          <header className="game-top">
            <button className="btn btn-ghost small" onClick={() => open()}><ArrowLeft size={16} /> Бүх тоглоом</button>
            <span className="game-title" style={{ "--hue": hue } as React.CSSProperties}>
              <span className="game-icon small" aria-hidden="true"><Icon size={16} /></span>
              <h1>{name}</h1>
            </span>
            <span className="game-best"><Trophy size={14} aria-hidden="true" /> Дээд: {board?.best[id] ?? "—"}</span>
          </header>
          <Play key={id} onFinish={finish} />
        </div>
      </div>
    );
  }

  const rows = board?.boards[tab] ?? [];
  return (
    <div className="page">
      <div className="page-inner games-page">
        <header className="page-head">
          <h1>Тоглоом</h1>
          <p>Хичээлийн завсарлагаанаар амсхийж, найзуудтайгаа оноогоо өрсөлдүүлээрэй.</p>
        </header>

        <div className="game-grid">
          {GAMES.map(({ id, name, desc, icon: Icon, hue }) => (
            <button key={id} className="game-card" style={{ "--hue": hue } as React.CSSProperties} onClick={() => open(id)}>
              <span className="game-icon" aria-hidden="true"><Icon size={24} /></span>
              <strong>{name}</strong>
              <span className="game-desc">{desc}</span>
              <span className="game-foot">
                <span><Trophy size={13} aria-hidden="true" /> {board?.best[id] != null ? `Таны дээд: ${board.best[id]}` : "Тоглоогүй"}</span>
                <span className="game-go">Тоглох</span>
              </span>
            </button>
          ))}
        </div>

        <section className="card leaderboard" aria-labelledby="lb-title">
          <h2 id="lb-title"><Crown size={18} aria-hidden="true" /> Шилдэг тоглогчид</h2>
          <div className="tabs" role="tablist">
            {GAMES.map((g) => (
              <button key={g.id} role="tab" aria-selected={tab === g.id} onClick={() => setTab(g.id)}>{g.name}</button>
            ))}
          </div>
          {board && rows.length === 0 && <p className="empty">Одоогоор хэн ч тоглоогүй байна. Эхний оноог та тогтоогоорой!</p>}
          <LeaderRows rows={rows} />
        </section>

        <section className="community" aria-labelledby="cg-title">
          <header className="community-head">
            <span>
              <h2 id="cg-title"><Users size={18} aria-hidden="true" /> Оюутны тоглоомууд</h2>
              <p>Ангийнхны чинь бүтээсэн тоглоомууд. Өөрөө ч хийж болно — HTML, JavaScript мэддэг бол хэдхэн минут.</p>
            </span>
            <Link href="/games/make" className="btn btn-primary"><Plus size={16} /> Тоглоом хийх</Link>
          </header>
          {community && community.length === 0 && (
            <div className="card blank">
              <span className="blank-icon" aria-hidden="true"><Code2 size={24} /></span>
              <strong>Одоогоор оюутны тоглоом алга</strong>
              <p>Эхний тоглоомыг та хийгээрэй! Бэлэн жишээ кодоос эхэлж болно.</p>
            </div>
          )}
          <div className="game-grid">
            {community?.map((g) => (
              <button key={g.id} className="game-card" style={{ "--hue": g.hue } as React.CSSProperties}
                onClick={() => (g.published ? open(`u${g.id}`) : router.push(`/games/make?id=${g.id}`))}>
                <span className="game-icon" aria-hidden="true">{g.title.charAt(0).toUpperCase()}</span>
                <strong>{g.title} {!g.published && <span className="draft-chip">Ноорог</span>}</strong>
                <span className="game-desc">{g.description || "Тайлбаргүй"}</span>
                <span className="game-foot">
                  <span className="game-author">
                    <Avatar user={{ username: g.author, avatar: g.author_avatar }} size={20} />
                    {g.user_id === me.id ? "Та" : g.author} · {g.plays} тоглолт
                  </span>
                  <span className="game-go">{g.published ? "Тоглох" : "Засах"}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
