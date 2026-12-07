"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import type { ToastDetail } from "@/lib/toast";

type Item = ToastDetail & { id: number; leaving: boolean };
const LIFE_MS = 3800;
const LEAVE_MS = 260;

/** Top-right toast stack: fades/slides in, waits (paused while hovered), fades out. Max 4 at once. */
export default function Toaster() {
  const [items, setItems] = useState<Item[]>([]);
  const timers = useRef(new Map<number, number>());
  const seq = useRef(0);

  const dismiss = useCallback((id: number) => {
    const t = timers.current.get(id);
    if (t) clearTimeout(t);
    timers.current.delete(id);
    setItems((all) => all.map((i) => (i.id === id ? { ...i, leaving: true } : i)));
    window.setTimeout(() => setItems((all) => all.filter((i) => i.id !== id)), LEAVE_MS);
  }, []);

  const arm = useCallback((id: number, ms = LIFE_MS) => {
    timers.current.set(id, window.setTimeout(() => dismiss(id), ms));
  }, [dismiss]);

  useEffect(() => {
    const onToast = (e: Event) => {
      const { text, kind } = (e as CustomEvent<ToastDetail>).detail;
      const id = ++seq.current;
      setItems((all) => {
        const next = [...all, { id, text, kind, leaving: false }];
        const over = next.filter((i) => !i.leaving).length - 4;
        if (over > 0) next.filter((i) => !i.leaving).slice(0, over).forEach((i) => queueMicrotask(() => dismiss(i.id)));
        return next;
      });
      arm(id, kind === "error" ? LIFE_MS + 2000 : LIFE_MS);
    };
    window.addEventListener("hub:toast", onToast);
    const map = timers.current;
    return () => {
      window.removeEventListener("hub:toast", onToast);
      map.forEach((t) => clearTimeout(t));
    };
  }, [arm, dismiss]);

  return (
    <div className="toaster" aria-live="polite" aria-relevant="additions">
      {items.map((t) => (
        <div key={t.id} className="toast-item" data-kind={t.kind} data-leaving={t.leaving} role={t.kind === "error" ? "alert" : "status"}
          onMouseEnter={() => { const x = timers.current.get(t.id); if (x) clearTimeout(x); }}
          onMouseLeave={() => !t.leaving && arm(t.id, 1600)}>
          {t.kind === "success" ? <CheckCircle2 size={18} aria-hidden="true" /> : t.kind === "error" ? <AlertCircle size={18} aria-hidden="true" /> : <Info size={18} aria-hidden="true" />}
          <span>{t.text}</span>
          <button className="toast-x" onClick={() => dismiss(t.id)} aria-label="Хаах"><X size={15} /></button>
        </div>
      ))}
    </div>
  );
}
