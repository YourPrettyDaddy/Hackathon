"use client";

import { useEffect, useRef, useState } from "react";
import { Calculator, Play } from "lucide-react";
import type { FinishProps } from "../Games";
import { Result, useElapsed } from "./shared";

const LIMIT = 60;
type Problem = { text: string; answer: number };

const rnd = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));

/** Problems get a little harder as the streak grows. */
function makeProblem(level: number): Problem {
  const big = 10 + level * 5;
  switch (rnd(0, level < 3 ? 1 : 3)) {
    case 0: { const a = rnd(2, big), b = rnd(2, big); return { text: `${a} + ${b}`, answer: a + b }; }
    case 1: { const a = rnd(5, big + 10), b = rnd(1, a); return { text: `${a} − ${b}`, answer: a - b }; }
    case 2: { const a = rnd(2, 12), b = rnd(2, 9 + Math.min(level, 6)); return { text: `${a} × ${b}`, answer: a * b }; }
    default: { const b = rnd(2, 9), q = rnd(2, 12); return { text: `${b * q} ÷ ${b}`, answer: q }; }
  }
}

export default function MathGame({ onFinish }: FinishProps) {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [problem, setProblem] = useState<Problem>({ text: "", answer: 0 });
  const [value, setValue] = useState("");
  const [score, setScore] = useState(0);
  const [solved, setSolved] = useState(0);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(0);
  const [flash, setFlash] = useState<"" | "right" | "wrong">("");
  const inputRef = useRef<HTMLInputElement>(null);
  const elapsed = useElapsed(startedAt, !!startedAt);
  const left = Math.max(0, LIMIT - elapsed);
  const over = !!startedAt && left <= 0;

  function start() {
    setScore(0);
    setSolved(0);
    setStreak(0);
    setBest(0);
    setValue("");
    setProblem(makeProblem(0));
    setStartedAt(Date.now());
  }

  useEffect(() => {
    if (startedAt && !over) inputRef.current?.focus();
  }, [startedAt, over, problem]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (over || value.trim() === "") return;
    if (Number(value) === problem.answer) {
      const s = streak + 1;
      setStreak(s);
      setBest((b) => Math.max(b, s));
      setSolved((n) => n + 1);
      setScore((p) => p + 10 + Math.min(s - 1, 10) * 2);
      setFlash("right");
      setProblem(makeProblem(Math.floor((solved + 1) / 3)));
    } else {
      setStreak(0);
      setFlash("wrong");
    }
    setValue("");
    setTimeout(() => setFlash(""), 300);
  }

  if (!startedAt) {
    return (
      <div className="card game-intro">
        <span className="game-icon big" style={{ "--hue": 28 } as React.CSSProperties} aria-hidden="true"><Calculator size={30} /></span>
        <h2>60 секундийн сорил</h2>
        <p>Нэмэх, хасах, үржих, хуваах. Зөв хариулт бүр 10 оноо, дараалан зөв бодвол нэмэлт оноо. Хариултаа бичээд Enter дар.</p>
        <button className="btn btn-primary" onClick={start} autoFocus><Play size={16} /> Эхлэх</button>
      </div>
    );
  }

  if (over) {
    return <Result score={score} onFinish={onFinish} onAgain={start} lines={[`${solved} бодлого зөв бодсон`, `Хамгийн урт цуваа: ${best}`]} />;
  }

  return (
    <div className="card math-stage">
      <div className="game-progress">
        <span>Зөв: <strong>{solved}</strong></span>
        <span className="quiz-timer" data-low={left <= 10}>{Math.ceil(left)} с</span>
        <span>Оноо: <strong>{score}</strong></span>
      </div>
      <div className="progress-bar" aria-hidden="true"><span style={{ width: `${(left / LIMIT) * 100}%` }} data-low={left <= 10} /></div>
      <form onSubmit={submit} className="math-form" data-flash={flash || undefined}>
        <label htmlFor="math-answer" className="math-problem">{problem.text} =</label>
        <input id="math-answer" ref={inputRef} className="input math-input" inputMode="numeric" autoComplete="off"
          value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d-]/g, ""))} />
        <button className="btn btn-primary">Шалгах</button>
      </form>
      {streak >= 3 && <p className="math-streak">🔥 {streak} дараалан зөв!</p>}
    </div>
  );
}
