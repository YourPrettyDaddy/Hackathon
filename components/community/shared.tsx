"use client";

import { Globe, Lock } from "lucide-react";

export type PostMode = "open" | "approved";
export type Access = "post" | "pending" | "ask";
export type Department = {
  id: number; name: string; short: string; description: string; hue: number; post_mode: PostMode; created_by: number | null;
  posts: number; authors: number; last_post: string | null;
};

export const HUES = [222, 200, 262, 300, 340, 12, 28, 152, 172];

/** "МТ" from the short name, else the initials of the name. */
export const emblem = (d: { short?: string | null; name: string }) =>
  (d.short || d.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("")).toUpperCase().slice(0, 4);

export function ModeChip({ mode }: { mode: PostMode }) {
  return mode === "open" ? (
    <span className="mode-chip" data-mode="open"><Globe size={12} aria-hidden="true" /> Бүгд бичнэ</span>
  ) : (
    <span className="mode-chip" data-mode="approved"><Lock size={12} aria-hidden="true" /> Зөвшөөрөлтэй</span>
  );
}
