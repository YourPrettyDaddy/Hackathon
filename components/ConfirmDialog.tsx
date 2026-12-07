"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Ask = { title: string; body?: string; confirm?: string; danger?: boolean };

/**
 * In-app replacement for window.confirm: `const [dialog, ask] = useConfirm()`, render `{dialog}`,
 * then `if (!(await ask({ title: "…" }))) return;`. Esc / backdrop cancel; focus starts on «Болих».
 */
export function useConfirm() {
  const [req, setReq] = useState<(Ask & { resolve: (ok: boolean) => void }) | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  const ask = useCallback((a: Ask) => new Promise<boolean>((resolve) => setReq({ ...a, resolve })), []);
  const close = useCallback((ok: boolean) => {
    setReq((r) => {
      r?.resolve(ok);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!req) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [req, close]);

  const dialog = req && (
    <div className="dialog-scrim" onClick={() => close(false)}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="cfm-h" aria-describedby={req.body ? "cfm-d" : undefined}
        onClick={(e) => e.stopPropagation()}>
        <h2 id="cfm-h">{req.title}</h2>
        {req.body && <p id="cfm-d">{req.body}</p>}
        <div className="form-actions">
          <button ref={cancelRef} className="btn btn-secondary" onClick={() => close(false)}>Болих</button>
          <button className={req.danger === false ? "btn btn-primary" : "btn btn-danger-solid"} onClick={() => close(true)}>
            {req.confirm ?? "Тийм"}
          </button>
        </div>
      </div>
    </div>
  );
  return [dialog, ask] as const;
}
