"use client";

import { useEffect, useState } from "react";
import { Brain, Check, Play, Timer, X } from "lucide-react";
import type { FinishProps } from "../Games";
import { Result, shuffle, useElapsed } from "./shared";

/** Questions drawn from the handbook in knowledge/ (the first answer is the right one). */
const QUESTIONS: { q: string; a: string[]; why: string }[] = [
  { q: "1 багц цаг нь хэдэн цагтай тэнцүү вэ?", a: ["48 цаг", "32 цаг", "40 цаг", "60 цаг"], why: "Багшийн удирдлагатай болон бие даан суралцах цаг хоёулаа орно (БСЗБЖ 3.2)." },
  { q: "Үндсэн хөтөлбөрөөр бакалаврын зэрэг авахад хамгийн багадаа хэдэн багц цаг судлах вэ?", a: ["120", "100", "130", "144"], why: "120 ба түүнээс дээш багц цагийг 3-аас багагүй жил судална (БСЗБЖ 1.2.1)." },
  { q: "Хичээлд тэнцэх доод оноо хэд вэ?", a: ["60", "50", "65", "70"], why: "60 оноо = D-. 59 ба түүнээс доош бол F." },
  { q: "90–94 оноо ямар үсгэн үнэлгээ вэ?", a: ["A", "A+", "B+", "A-"], why: "95–100 нь A+, 90–94 нь A (голч 3.7)." },
  { q: "Журамд F үнэлгээний голч оноог хэд гэж заасан бэ?", a: ["0.5", "0", "1.0", "0.3"], why: "БСЗБЖ-ийн Хүснэгт №1-д F-ийн голч оноо 0.5." },
  { q: "Хичээлийн хэдээс дээш хэсгийг тасалбал эцсийн шалгалтад оруулахгүй вэ?", a: ["1/3", "1/4", "1/2", "2/3"], why: "1/3-ээс дээш тасалбал эцсийн үнэлгээ WF болно (БСЗБЖ 5.2.4)." },
  { q: "Ирцэд хэдэн хүртэл оноо өгдөг вэ?", a: ["10", "5", "15", "20"], why: "Ирц — 10 хүртэл оноо (БСЗБЖ 3.5.1)." },
  { q: "Намар, хаврын улирал тус бүр хэдэн долоо хоног үргэлжлэх вэ?", a: ["16", "12", "14", "18"], why: "Өвөл, зун 5 долоо хоног; модуль 8 долоо хоног (БСЗБЖ 2.5)." },
  { q: "Хичээлийн жил хэдэн улиралтай вэ?", a: ["4", "2", "3", "5"], why: "Намар, өвөл, хавар, зун." },
  { q: "Хичээлийн хэдэн хувь нь видео хичээл хэлбэрээр явагддаг вэ?", a: ["25%", "10%", "50%", "30%"], why: "Видеог танхимын хичээлээс өмнө үзэж, сорилыг заавал өгнө (БСЗБЖ 3.3)." },
  { q: "Нэг улиралд хамгийн ихдээ хэдэн хичээл давтан судалж болох вэ?", a: ["3", "2", "4", "5"], why: "Нэг улиралд 3-аас дээш хичээл давтан судлахгүй." },
  { q: "Шинэ элсэгчдийн анги хэдэн хүртэл оюутантай байдаг вэ?", a: ["30", "25", "40", "35"], why: "Анги бүрт зөвлөх багш, ментор оюутан томилогдоно (БСЗБЖ 2.4)." },
  { q: "ЭША форматын үндсэн бичвэрийн фонт аль нь вэ?", a: ["Times New Roman 12pt", "Arial 11pt", "Times New Roman 14pt", "Calibri 12pt"], why: "Хоёр талд тэгшилж, мөрийн зай 1.5." },
  { q: "ЭША форматаар хуудасны зүүн захын зай хэдэн см вэ?", a: ["3.0 см", "2.0 см", "2.5 см", "3.5 см"], why: "Дээд 2.5, доод 2.0, зүүн 3.0, баруун 2.0 см." },
  { q: "ЭША форматын мөр хоорондын зай хэд вэ?", a: ["1.5", "1.0", "2.0", "1.15"], why: "Line spacing = Multiple, At = 1.5." },
  { q: "Хүснэгтийн гарчгийг хаана бичих вэ?", a: ["Хүснэгтийн дээр", "Хүснэгтийн доор", "Хүснэгтийн баруун талд", "Хүснэгт дотор"], why: "Гарчиг дээр, эх сурвалж доор (10pt, налуу)." },
  { q: "Хуудасны дугаарлалт аль хэсгээс эхлэх вэ?", a: ["Оршил", "Нүүр хуудас", "Агуулга", "Бүлэг 1"], why: "Нүүр хуудас, Агуулга дугааргүй." },
  { q: "Хуудасны дугаарыг хаана байрлуулах вэ?", a: ["Баруун дээд буланд", "Доод төвд", "Баруун доод буланд", "Зүүн дээд буланд"], why: "Араб тоогоор, баруун дээд буланд." },
];

const COUNT = 10;
const LIMIT = 20; // seconds per question

type Q = { q: string; options: string[]; answer: string; why: string };
const makeQuiz = (): Q[] => shuffle(QUESTIONS).slice(0, COUNT).map((x) => ({ q: x.q, options: shuffle(x.a), answer: x.a[0], why: x.why }));

export default function QuizGame({ onFinish }: FinishProps) {
  const [quiz, setQuiz] = useState<Q[]>([]);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [right, setRight] = useState(0);
  const [gained, setGained] = useState(0);
  const [askedAt, setAskedAt] = useState<number | null>(null);
  const elapsed = useElapsed(askedAt, !picked && i < quiz.length);
  const left = Math.max(0, LIMIT - elapsed);

  function start() {
    setQuiz(makeQuiz());
    setI(0);
    setScore(0);
    setRight(0);
    setPicked(null);
    setAskedAt(Date.now());
  }

  function choose(option: string) {
    if (picked) return;
    setPicked(option);
    if (option === quiz[i].answer) {
      const pts = 100 + Math.round((left / LIMIT) * 50);
      setGained(pts);
      setScore((s) => s + pts);
      setRight((n) => n + 1);
    } else setGained(0);
  }

  // Time's up counts as a wrong answer.
  useEffect(() => {
    if (quiz.length && i < quiz.length && !picked && left <= 0) setPicked("⏱");
  }, [left, picked, quiz.length, i]);

  function next() {
    setI((n) => n + 1);
    setPicked(null);
    setAskedAt(Date.now());
  }

  if (!quiz.length) {
    return (
      <div className="card game-intro">
        <span className="game-icon big" style={{ "--hue": 222 } as React.CSSProperties} aria-hidden="true"><Brain size={30} /></span>
        <h2>Журмаа хэр мэдэх вэ?</h2>
        <p>Кредит, дүн, шалгалт, ЭША форматын {COUNT} асуулт. Асуулт бүрт {LIMIT} секунд. Зөв хариулт 100 оноо, хурдан бол +50 хүртэл.</p>
        <button className="btn btn-primary" onClick={start} autoFocus><Play size={16} /> Эхлэх</button>
      </div>
    );
  }

  if (i >= quiz.length) {
    return (
      <Result score={score} onFinish={onFinish} onAgain={start}
        lines={[`${quiz.length}-аас ${right} зөв`, right >= 8 ? "Журмын мэргэжилтэн!" : "«Журам, стандарт» цэснээс дэлгэрэнгүй уншаарай."]} />
    );
  }

  const cur = quiz[i];
  return (
    <div className="card quiz-stage">
      <div className="game-progress">
        <span>Асуулт {i + 1} / {quiz.length}</span>
        <span className="quiz-timer" data-low={left <= 5 && !picked}><Timer size={14} aria-hidden="true" /> {Math.ceil(left)} с</span>
        <span>Оноо: <strong>{score}</strong></span>
      </div>
      <div className="progress-bar" aria-hidden="true"><span style={{ width: `${(left / LIMIT) * 100}%` }} data-low={left <= 5} /></div>

      <h2 className="quiz-q">{cur.q}</h2>
      <div className="options" role="group" aria-label="Хариултууд">
        {cur.options.map((o) => {
          const state = !picked ? undefined : o === cur.answer ? "right" : o === picked ? "wrong" : "dim";
          return (
            <button key={o} className="option" data-state={state} onClick={() => choose(o)} disabled={!!picked}>
              <span><strong>{o}</strong></span>
              {state === "right" && <Check size={18} aria-hidden="true" />}
              {state === "wrong" && <X size={18} aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      {picked && (
        <div className="reveal" role="status">
          <span>
            <strong>{picked === cur.answer ? `Зөв! +${gained} оноо` : picked === "⏱" ? "Хугацаа дууслаа." : "Буруу."}</strong> {cur.why}
          </span>
          <button className="btn btn-primary" onClick={next} autoFocus>{i + 1 < quiz.length ? "Дараагийн асуулт" : "Дүнгээ харах"}</button>
        </div>
      )}
    </div>
  );
}
