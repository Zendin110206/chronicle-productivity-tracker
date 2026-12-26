export const THEME_STORAGE_KEY = "chronicle:theme";

/**
 * Runs in the head, before anything is painted. Without it, a dark page would
 * flash white for a moment on every visit.
 */
export const THEME_SCRIPT = `(() => {
  let theme = null;
  try { theme = localStorage.getItem("${THEME_STORAGE_KEY}"); } catch {}
  const dark = theme === "dark" || (theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
})()`;
