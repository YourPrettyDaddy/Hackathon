"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Music, Play, Volume2, X } from "lucide-react";
import type { FinishProps } from "../Games";
import { Result, shuffle } from "./shared";

/**
 * Public-domain melodies, played with the Web Audio API (no audio files).
 * Notes are "NAME+OCTAVE:BEATS", e.g. "D#5:.5".
 */
const SONGS: { title: string; mn?: string; notes: string }[] = [
  { title: "Twinkle Twinkle Little Star", mn: "Гялалзаж гялалзаж, бяцхан од", notes: "C4:1 C4:1 G4:1 G4:1 A4:1 A4:1 G4:2 F4:1 F4:1 E4:1 E4:1 D4:1 D4:1 C4:2" },
  { title: "Mary Had a Little Lamb", notes: "E4:1 D4:1 C4:1 D4:1 E4:1 E4:1 E4:2 D4:1 D4:1 D4:2 E4:1 G4:1 G4:2" },
  { title: "Ode to Joy", mn: "Баяр баясгалангийн дуу — Бетховен", notes: "E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1 E4:1.5 D4:.5 D4:2" },
  { title: "Happy Birthday", mn: "Төрсөн өдрийн мэнд", notes: "G4:.75 G4:.25 A4:1 G4:1 C5:1 B4:2 G4:.75 G4:.25 A4:1 G4:1 D5:1 C5:2" },
  { title: "Jingle Bells", mn: "Хонх жингэнэнэ", notes: "E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1.5 D4:.5 E4:4" },
  { title: "Frère Jacques", notes: "C4:1 D4:1 E4:1 C4:1 C4:1 D4:1 E4:1 C4:1 E4:1 F4:1 G4:2 E4:1 F4:1 G4:2" },
  { title: "London Bridge Is Falling Down", notes: "G4:1.5 A4:.5 G4:1 F4:1 E4:1 F4:1 G4:2 D4:1 E4:1 F4:2 E4:1 F4:1 G4:2" },
  { title: "Row, Row, Row Your Boat", notes: "C4:1.5 C4:1.5 C4:1 D4:.5 E4:1.5 E4:1 D4:.5 E4:1 F4:.5 G4:3" },
  { title: "Old MacDonald Had a Farm", notes: "G4:1 G4:1 G4:1 D4:1 E4:1 E4:1 D4:2 B4:1 B4:1 A4:1 A4:1 G4:2" },
  { title: "Für Elise", mn: "Элизэд — Бетховен", notes: "E5:.5 D#5:.5 E5:.5 D#5:.5 E5:.5 B4:.5 D5:.5 C5:.5 A4:1.5" },
  { title: "Yankee Doodle", notes: "C4:1 C4:1 D4:1 E4:1 C4:1 E4:1 D4:2 C4:1 C4:1 D4:1 E4:1 C4:2 B3:2" },
  { title: "Amazing Grace", notes: "D4:1 G4:2 B4:.5 G4:.5 B4:2 A4:1 G4:2 E4:1 D4:2" },
];

const ROUNDS = 8;
const BEAT = 0.34; // seconds per beat
const SEMI: Record<string, number> = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };

function freq(note: string) {
  const m = /^([A-G]#?)(\d)$/.exec(note);
  if (!m) return 440;
  const midi = (Number(m[2]) + 1) * 12 + SEMI[m[1]];
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Schedules the melody on the context; returns its length in seconds. */
function playMelody(ctx: AudioContext, notes: string) {
  let t = ctx.currentTime + 0.05;
  const out = ctx.createGain();
  out.gain.value = 0.22;
  out.connect(ctx.destination);
  for (const part of notes.split(" ")) {
    const [name, beats] = part.split(":");
    const len = Number(beats) * BEAT;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = freq(name);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(1, t + 0.02);
    env.gain.exponentialRampToValueAtTime(0.001, t + len * 0.95);
    osc.connect(env).connect(out);
    osc.start(t);
    osc.stop(t + len);
    t += len;
  }
  return t - ctx.currentTime;
}

type Round = { song: (typeof SONGS)[number]; options: (typeof SONGS)[number][] };

function makeRounds(): Round[] {
  return shuffle(SONGS).slice(0, ROUNDS).map((song) => ({
    song,
    options: shuffle([song, ...shuffle(SONGS.filter((s) => s !== song)).slice(0, 3)]),
  }));
}

export default function SongGame({ onFinish }: FinishProps) {
  const [rounds, setRounds] = useState<Round[]>([]);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [right, setRight] = useState(0);
  const [playingUntil, setPlayingUntil] = useState(0);
  const [firstPlay, setFirstPlay] = useState<number | null>(null);
  const [gained, setGained] = useState(0);
  const ctxRef = useRef<AudioContext | null>(null);

  const stop = useCallback(() => {
    const ctx = ctxRef.current;
    ctxRef.current = null;
    if (ctx && ctx.state !== "closed") ctx.close().catch(() => {});
  }, []);
  useEffect(() => stop, [stop]);

  const play = useCallback((notes: string) => {
    // A fresh context per play stops whatever was still sounding.
    stop();
    const ctx = new AudioContext();
    ctxRef.current = ctx;
    const secs = playMelody(ctx, notes);
    setPlayingUntil(Date.now() + secs * 1000);
    setFirstPlay((f) => f ?? Date.now());
  }, [stop]);

  const [, tick] = useState(0);
  useEffect(() => {
    if (playingUntil <= Date.now()) return;
    const t = setTimeout(() => tick((n) => n + 1), playingUntil - Date.now() + 20);
    return () => clearTimeout(t);
  }, [playingUntil]);
  const isPlaying = playingUntil > Date.now();

  function start() {
    const r = makeRounds();
    setRounds(r);
    setI(0);
    setScore(0);
    setRight(0);
    setPicked(null);
    setFirstPlay(null);
    play(r[0].song.notes);
  }

  function guess(title: string) {
    if (picked) return;
    setPicked(title);
    const round = rounds[i];
    if (title === round.song.title) {
      const secs = firstPlay ? (Date.now() - firstPlay) / 1000 : 15;
      const pts = 100 + Math.max(0, Math.round(50 - secs * 4));
      setGained(pts);
      setScore((s) => s + pts);
      setRight((n) => n + 1);
    } else setGained(0);
  }

  function next() {
    const n = i + 1;
    setI(n);
    setPicked(null);
    setFirstPlay(null);
    if (n < rounds.length) play(rounds[n].song.notes);
    else stop();
  }

  if (!rounds.length) {
    return (
      <div className="card game-intro">
        <span className="game-icon big" style={{ "--hue": 280 } as React.CSSProperties} aria-hidden="true"><Music size={30} /></span>
        <h2>Аяыг сонсоод дууг тааварла</h2>
        <p>{ROUNDS} үе. Зөв хариулт бүр 100 оноо, хурдан таавал +50 хүртэл нэмэлт оноо. Чанга яригчаа асаагаарай.</p>
        <button className="btn btn-primary" onClick={start} autoFocus><Play size={16} /> Эхлэх</button>
      </div>
    );
  }

  if (i >= rounds.length) {
    return (
      <Result score={score} onFinish={onFinish} onAgain={start}
        lines={[`${rounds.length}-аас ${right} дууг зөв таасан`, right === rounds.length ? "Бүгдийг нь! Хөгжмийн мэргэжилтэн үү?" : "Дахин оролдоод бүгдийг таагаарай."]} />
    );
  }

  const round = rounds[i];
  return (
    <div className="card song-stage">
      <div className="game-progress">
        <span>Үе {i + 1} / {rounds.length}</span>
        <span>Оноо: <strong>{score}</strong></span>
      </div>
      <div className="progress-bar" aria-hidden="true"><span style={{ width: `${(i / rounds.length) * 100}%` }} /></div>

      <button className="song-play" data-playing={isPlaying} onClick={() => play(round.song.notes)} aria-label="Аяыг дахин сонсох">
        <span className="eq" aria-hidden="true"><i /><i /><i /><i /><i /></span>
        <Volume2 size={18} aria-hidden="true" /> {isPlaying ? "Тоглож байна…" : "Дахин сонсох"}
      </button>

      <div className="options" role="group" aria-label="Аль дуу вэ?">
        {round.options.map((o) => {
          const state = !picked ? undefined : o.title === round.song.title ? "right" : o.title === picked ? "wrong" : "dim";
          return (
            <button key={o.title} className="option" data-state={state} onClick={() => guess(o.title)} disabled={!!picked}>
              <span>
                <strong>{o.title}</strong>
                {o.mn && <small>{o.mn}</small>}
              </span>
              {state === "right" && <Check size={18} aria-hidden="true" />}
              {state === "wrong" && <X size={18} aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      {picked && (
        <div className="reveal" role="status">
          <span>{picked === round.song.title ? `Зөв! +${gained} оноо` : `Буруу. Зөв хариулт: ${round.song.title}`}</span>
          <button className="btn btn-primary" onClick={next} autoFocus>{i + 1 < rounds.length ? "Дараагийн дуу" : "Дүнгээ харах"}</button>
        </div>
      )}
    </div>
  );
}
