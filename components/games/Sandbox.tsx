"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Runs a student's game (one HTML file) in a locked-down frame:
 * - sandbox without allow-same-origin: an opaque origin, so no cookies, storage or access to UFE Hub;
 * - no forms, pop-ups or top-level navigation;
 * - a CSP that blocks every network request, so nothing is loaded from or sent to the internet.
 * The game reports a score with `ufe.score(n)`, which posts a message to this page.
 */
const CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline' 'unsafe-eval'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "media-src data: blob:",
  "font-src data:",
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join("; ");

const BRIDGE = `<script>
window.ufe = Object.freeze({
  score: function (n) { parent.postMessage({ type: "ufe:score", score: Number(n) }, "*"); }
});
</script>`;

/** Puts the CSP and the ufe bridge first in the document (after a doctype, if any). */
export function buildDoc(code: string) {
  const head = `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CSP}"><meta name="viewport" content="width=device-width, initial-scale=1">${BRIDGE}`;
  const m = /^\s*<!doctype[^>]*>/i.exec(code);
  return m ? m[0] + head + code.slice(m[0].length) : "<!DOCTYPE html>" + head + code;
}

export default function Sandbox({ code, onScore, title, runKey = 0 }: { code: string; onScore?: (score: number) => void; title: string; runKey?: number }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const loads = useRef(0);
  const [reset, setReset] = useState(0);
  const scoreRef = useRef(onScore);
  scoreRef.current = onScore;

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      const d = e.data as { type?: string; score?: number };
      if (d?.type === "ufe:score" && Number.isFinite(d.score)) scoreRef.current?.(Math.max(0, Math.round(d.score!)));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    loads.current = 0;
  }, [code, runKey, reset]);

  return (
    <iframe
      key={`${runKey}-${reset}`}
      ref={frame}
      className="sandbox-frame"
      title={title}
      srcDoc={buildDoc(code)}
      sandbox="allow-scripts allow-pointer-lock"
      referrerPolicy="no-referrer"
      allow="autoplay"
      // A game may not leave its own page: any second load (navigation away) puts the game back.
      onLoad={() => {
        loads.current += 1;
        if (loads.current > 1) setReset((n) => n + 1);
      }}
    />
  );
}
