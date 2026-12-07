"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Award, BookOpen, Briefcase, FileCheck2, GraduationCap, Home, Languages, Phone, Scale, Search, ShieldCheck, ClipboardCheck } from "lucide-react";

type Doc = { slug: string; title: string; category: string; summary: string; text: string };

const ICONS: Record<string, typeof BookOpen> = {
  "Хичээлийн систем": BookOpen,
  "Баримт бичгийн стандарт": FileCheck2,
  "Лавлах": Phone,
  "Журам ба дүрэм": Scale,
  "Ёс зүй": ShieldCheck,
  "Шалгалт ба үнэлгээ": ClipboardCheck,
  "Тэтгэлэг ба урамшуулал": Award,
  "Дадлага": Briefcase,
  "Гадаад хэл": Languages,
  "Оюутны амьдрал": Home,
  "Хөтөлбөр": GraduationCap,
};

export default function DocBrowser({ docs }: { docs: Doc[] }) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return docs;
    return docs.filter((d) => d.title.toLowerCase().includes(s) || d.summary.toLowerCase().includes(s) || d.text.includes(s));
  }, [q, docs]);

  const groups = useMemo(() => {
    const map = new Map<string, Doc[]>();
    for (const d of filtered) map.set(d.category, [...(map.get(d.category) ?? []), d]);
    return [...map.entries()];
  }, [filtered]);

  return (
    <>
      <div className="search">
        <Search size={18} aria-hidden="true" />
        <label htmlFor="doc-search" className="sr-only">Баримт хайх</label>
        <input id="doc-search" className="input" type="search" placeholder="Хайх: GPA, маржин, тэтгэлэг, чөлөө…"
          value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {groups.length === 0 && <div className="empty">«{q}» гэсэн үгээр баримт олдсонгүй.</div>}

      {groups.map(([cat, items]) => {
        const Icon = ICONS[cat] ?? BookOpen;
        return (
          <section key={cat} className="doc-group" aria-labelledby={`g-${cat}`}>
            <h2 id={`g-${cat}`}>{cat}</h2>
            <div className="doc-grid">
              {items.map((d) => (
                <Link key={d.slug} href={`/handbook/${d.slug}`} className="doc-card">
                  <span className="doc-icon" aria-hidden="true"><Icon size={18} /></span>
                  <h3>{d.title}</h3>
                  <p>{d.summary}</p>
                  <span className="more">Унших <ArrowRight size={14} /></span>
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
