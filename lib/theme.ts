// Day/night mode, shared by the server layout and the toggle.

export type Theme = "day" | "night";
export const THEME_KEY = "ufe-theme";
export const BAR_COLOR: Record<Theme, string> = { day: "#f2f2f8", night: "#060a1c" };

/**
 * Runs in <head> before the page paints, so night mode never flashes white:
 * the saved choice, else the system setting. Must not throw.
 */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");if(t!=="day"&&t!=="night")t=matchMedia("(prefers-color-scheme: dark)").matches?"night":"day";var r=document.documentElement;r.dataset.theme=t;var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",t==="night"?"${BAR_COLOR.night}":"${BAR_COLOR.day}");}catch(e){}})();`;
