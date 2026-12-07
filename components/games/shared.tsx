"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, Trophy } from "lucide-react";
import Avatar from "../Avatar";
import type { FinishProps } from "../Games";
import type { PublicUser } from "@/lib/client";

export type Row = PublicUser & { score: number; me: boolean; friend: boolean };

/** Top-five list: rank, person, best score. */
export function LeaderRows({ rows }: { rows: Row[] }) {
  return (
    <ol className="lb-rows">
      {rows.map((r, i) => (
        <li key={r.id} data-me={r.me}>
          <span className="lb-rank" data-top={i < 3 ? i + 1 : undefined}>{i + 1}</span>
          <Avatar user={r} size={32} />
          <span className="lb-name">
            <strong>{r.username}{r.me && " (та)"}</strong>
            <small>{r.role === "teacher" ? "Багш" : r.student_code}{r.friend && " · найз"}</small>
          </span>
          <span className="lb-score">{r.score}</span>
        </li>
      ))}
    </ol>
  );
}

export function shuffle<T>(list: readonly T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** End-of-game panel: saves the score once, then says whether it is a new best. */
export function Result({ score, lines, onFinish, onAgain }: { score: number; lines: string[]; onAgain: () => void } & FinishProps) {
  const [saved, setSaved] = useState<"saving" | "record" | "done" | "error">("saving");
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    onFinish(score).then((r) => setSaved(r ? (r.record ? "record" : "done") : "error"));
  }, [onFinish, score]);

  return (
    <div className="card game-result" role="status">
      <span className="result-trophy" aria-hidden="true"><Trophy size={28} /></span>
      <p className="result-label">Таны оноо</p>
      <p className="result-score">{score}</p>
      {saved === "record" && <p className="result-record">Шинэ дээд амжилт!</p>}
      {saved === "error" && <p className="result-note">Оноог хадгалж чадсангүй.</p>}
      <ul className="result-lines">
        {lines.map((l) => <li key={l}>{l}</li>)}
      </ul>
      <button className="btn btn-primary" onClick={onAgain} autoFocus><RotateCcw size={16} /> Дахин тоглох</button>
    </div>
  );
}

/** Seconds since `start` (0 when not started), ticking every 250 ms while `running`. */
export function useElapsed(start: number | null, running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [running]);
  return start ? Math.max(0, (now - start) / 1000) : 0;
}
