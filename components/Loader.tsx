"use client";

import LottieArt from "./LottieArt";

/**
 * The crying snow-leopard animation shown while something loads or waits, with a short
 * label for everyone (and screen readers). Fades in after a short delay so quick loads
 * don't flash it.
 */
export default function Loader({ label = "Ачаалж байна…", size = 120, page = false }: { label?: string; size?: number; page?: boolean }) {
  const body = (
    <div className="loader" role="status" aria-live="polite">
      <LottieArt src="/animations/snow-leopard-loading.json" size={size} stillFrame={60} className="loader-art" />
      {label && <span className="loader-label">{label}</span>}
    </div>
  );
  return page ? <div className="page"><div className="loader-page">{body}</div></div> : body;
}
