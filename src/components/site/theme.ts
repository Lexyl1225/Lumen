import type { CSSProperties } from "react";
import type { ReaderPrefs } from "@/db/schema";

export const DEFAULT_PREFS: ReaderPrefs = { theme: "paper", fontSize: 20, lineHeight: 1.7, measure: 36 };
export const PREFS_STORAGE_KEY = "lumen:prefs";

export function prefsToStyle(prefs: ReaderPrefs | null): CSSProperties | undefined {
  if (!prefs) return undefined;
  return {
    ["--reader-size" as string]: `${prefs.fontSize}px`,
    ["--reader-leading" as string]: String(prefs.lineHeight),
    ["--reader-measure" as string]: `${prefs.measure}rem`,
  };
}

/**
 * Runs before paint. Signed-in readers get their saved prefs from the server
 * (data-server-prefs); everyone else gets them from localStorage.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var d=document.documentElement;if(d.getAttribute("data-server-prefs")==="1")return;var p=JSON.parse(localStorage.getItem("${PREFS_STORAGE_KEY}")||"null");if(!p)return;if(p.theme==="paper"||p.theme==="sepia"||p.theme==="night")d.setAttribute("data-theme",p.theme);if(p.fontSize)d.style.setProperty("--reader-size",Number(p.fontSize)+"px");if(p.lineHeight)d.style.setProperty("--reader-leading",String(Number(p.lineHeight)));if(p.measure)d.style.setProperty("--reader-measure",Number(p.measure)+"rem")}catch(e){}})();`;

export function applyPrefs(prefs: ReaderPrefs) {
  const d = document.documentElement;
  d.setAttribute("data-theme", prefs.theme);
  d.style.setProperty("--reader-size", `${prefs.fontSize}px`);
  d.style.setProperty("--reader-leading", String(prefs.lineHeight));
  d.style.setProperty("--reader-measure", `${prefs.measure}rem`);
}
