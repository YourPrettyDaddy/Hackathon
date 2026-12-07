"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { BAR_COLOR, THEME_KEY, type Theme } from "@/lib/theme";

export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.add("theme-anim");
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR_COLOR[theme]);
  window.setTimeout(() => root.classList.remove("theme-anim"), 350);
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {}
}

/** Sun/moon button that switches between day and night mode. */
export default function ThemeToggle({ className = "icon-btn round theme-btn" }: { className?: string }) {
  const [theme, setTheme] = useState<Theme | null>(null);
  useEffect(() => {
    const t: Theme = document.documentElement.dataset.theme === "night" ? "night" : "day";
    setTheme(t);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR_COLOR[t]);
  }, []);

  const night = theme === "night";
  const label = night ? "Өдрийн горимд шилжих" : "Шөнийн горимд шилжих";
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        const next: Theme = night ? "day" : "night";
        applyTheme(next);
        setTheme(next);
      }}
      aria-label={label}
      title={label}
    >
      {night ? <Moon size={19} /> : <Sun size={19} />}
    </button>
  );
}
