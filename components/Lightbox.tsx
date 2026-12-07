"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

/** Full-screen photo. Esc, the ✕ or a tap outside the photo closes it; pinch-zoom works on phones. */
export default function Lightbox({ src, alt = "", close }: { src: string; alt?: string; close: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [close]);

  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label="Зураг томоор" onClick={close}>
      <button ref={closeRef} className="lightbox-close" onClick={close} aria-label="Хаах"><X size={22} /></button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} onClick={(e) => e.stopPropagation()} />
    </div>
  );
}
