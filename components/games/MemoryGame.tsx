"use client";

import { useEffect, useState } from "react";
import { Play, Puzzle } from "lucide-react";
import type { FinishProps } from "../Games";
import { Result, shuffle, useElapsed } from "./shared";

const FACES = ["📚", "✏️", "🎓", "🧮", "💻", "☕", "📝", "🔬"];
type Card = { id: number; face: string; open: boolean; done: boolean };

const deal = (): Card[] => shuffle([...FACES, ...FACES]).map((face, id) => ({ id, face, open: false, done: false }));

/** 1000 for a perfect game (8 moves, fast), less for each extra move and second. */
const scoreOf = (moves: number, secs: number) => Math.max(50, Math.round(1000 - (moves - FACES.length) * 25 - secs * 3));

export default function MemoryGame({ onFinish }: FinishProps) {
  const [cards, setCards] = useState<Card[]>([]);
  const [moves, setMoves] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [endedAt, setEndedAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const won = cards.length > 0 && cards.every((c) => c.done);
  const secs = useElapsed(startedAt, !!startedAt && !won);

  function start() {
    setCards(deal());
    setMoves(0);
    setStartedAt(null);
    setEndedAt(null);
  }

  useEffect(() => {
    if (won && !endedAt) setEndedAt(Date.now());
  }, [won, endedAt]);

  function flip(card: Card) {
    if (busy || card.open || card.done) return;
    if (!startedAt) setStartedAt(Date.now());
    const opened = cards.filter((c) => c.open && !c.done);
    const next = cards.map((c) => (c.id === card.id ? { ...c, open: true } : c));
    setCards(next);
    if (opened.length !== 1) return;
    setMoves((m) => m + 1);
    const other = opened[0];
    if (other.face === card.face) {
      setCards(next.map((c) => (c.id === card.id || c.id === other.id ? { ...c, done: true } : c)));
    } else {
      setBusy(true);
      setTimeout(() => {
        setCards((cs) => cs.map((c) => (c.id === card.id || c.id === other.id ? { ...c, open: false } : c)));
        setBusy(false);
      }, 750);
    }
  }

  if (!cards.length) {
    return (
      <div className="card game-intro">
        <span className="game-icon big" style={{ "--hue": 152 } as React.CSSProperties} aria-hidden="true"><Puzzle size={30} /></span>
        <h2>Ижил хосыг ол</h2>
        <p>16 хөзөр, 8 хос. Хоёр хөзрийг эргүүлж ижил бол хос болно. Цөөн нүүдэл, богино хугацаа — их оноо.</p>
        <button className="btn btn-primary" onClick={start} autoFocus><Play size={16} /> Эхлэх</button>
      </div>
    );
  }

  if (won && endedAt && startedAt) {
    const total = (endedAt - startedAt) / 1000;
    return <Result score={scoreOf(moves, total)} onFinish={onFinish} onAgain={start} lines={[`${moves} нүүдэл`, `${Math.round(total)} секунд`]} />;
  }

  return (
    <div className="card memory-stage">
      <div className="game-progress">
        <span>Нүүдэл: <strong>{moves}</strong></span>
        <span>Хос: <strong>{cards.filter((c) => c.done).length / 2}</strong> / {FACES.length}</span>
        <span>{Math.floor(secs)} с</span>
      </div>
      <div className="memory-grid">
        {cards.map((c) => (
          <button key={c.id} className="memory-card" data-open={c.open || c.done} data-done={c.done} onClick={() => flip(c)}
            aria-label={c.open || c.done ? c.face : "Хаалттай хөзөр"} disabled={c.done}>
            <span className="memory-inner">
              <span className="memory-back" aria-hidden="true">U</span>
              <span className="memory-face" aria-hidden="true">{c.face}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
