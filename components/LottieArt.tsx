"use client";

import { useEffect, useRef } from "react";

/** Each animation file is fetched once per page load and shared by every player showing it. */
const cache = new Map<string, Promise<unknown>>();
function loadData(src: string) {
  let p = cache.get(src);
  if (!p) {
    p = fetch(src).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.statusText))));
    p.catch(() => cache.delete(src)); // let a later player try again
    cache.set(src, p);
  }
  return p;
}

/**
 * Plays a Lottie animation from /public. Uses lottie-web's light build (SVG only, no
 * expressions, so an animation file can't run code), loaded on demand. With reduced motion
 * it shows `stillFrame` instead of playing. Decorative: hidden from screen readers.
 */
export default function LottieArt({ src, size, stillFrame = 0, className }: { src: string; size: number; stillFrame?: number; className?: string }) {
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let anim: { destroy(): void } | null = null;
    let cancelled = false;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    Promise.all([import("lottie-web/build/player/lottie_light"), loadData(src)])
      .then(([{ default: lottie }, animationData]) => {
        if (cancelled || !box.current) return;
        const a = lottie.loadAnimation({ container: box.current, renderer: "svg", loop: true, autoplay: !still, animationData });
        if (still) a.goToAndStop(stillFrame, true);
        anim = a;
      })
      .catch(() => {}); // purely decorative: nothing to show if it fails
    return () => {
      cancelled = true;
      anim?.destroy();
    };
  }, [src, stillFrame]);

  return <span ref={box} className={`lottie-art ${className ?? ""}`} style={{ width: size, height: size }} aria-hidden="true" />;
}
