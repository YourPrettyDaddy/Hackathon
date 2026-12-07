"use client";

import { useEffect } from "react";

export type ToastKind = "success" | "error" | "info";
export type ToastDetail = { text: string; kind: ToastKind };

/** Show a toast in the top-right corner (rendered by <Toaster/> in the root layout). */
export function toast(text: string, kind: ToastKind = "success") {
  if (typeof window === "undefined" || !text) return;
  window.dispatchEvent(new CustomEvent<ToastDetail>("hub:toast", { detail: { text, kind } }));
}

/**
 * Screens keep `{ ok, text }` status state: successes go to a toast (and are cleared), errors stay inline
 * next to the form they belong to.
 */
export function useSuccessToast(status: { ok: boolean; text: string } | null, clear: () => void) {
  useEffect(() => {
    if (status?.ok) {
      toast(status.text);
      clear();
    }
  }, [status, clear]);
}
