"use client";

import { useEffect, useRef, useState } from "react";
import Markdown from "./Markdown";

/**
 * Typewriter reveal for an AI answer: the shown text catches up with the streamed text a few characters per
 * frame (faster when far behind), with a blinking caret while typing. Answers that are already complete when
 * mounted (chat history) render at once, and so does everything under prefers-reduced-motion.
 */
export default function TypedMarkdown({ text, live }: { text: string; live: boolean }) {
  const [shown, setShown] = useState(() => (live ? 0 : text.length));
  const target = useRef(text.length);
  target.current = text.length;

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setShown(text.length);
      return;
    }
    if (shown >= text.length) return;
    const raf = requestAnimationFrame(() =>
      setShown((s) => Math.min(target.current, s + Math.max(2, Math.ceil((target.current - s) / 24))))
    );
    return () => cancelAnimationFrame(raf);
  }, [shown, text.length]);

  const n = Math.min(shown, text.length);
  const typing = live || n < text.length;
  return (
    <div className={typing ? "typing-live" : undefined}>
      <Markdown>{text.slice(0, n)}</Markdown>
    </div>
  );
}
