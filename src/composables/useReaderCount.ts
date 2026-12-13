/*
 * Counts a visit for the admin dashboard. Only on the live site, never for a signed-in editor,
 * an admin preview or an automated browser. "New reader" = this browser's first visit of the day
 * to that page (remembered in this browser only); nothing about the visitor is sent.
 */
import { useBackend } from "@/services";

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });

function seen(page: string): { reader: boolean; visitor: boolean } {
  try {
    const raw = JSON.parse(localStorage.getItem("journeys-seen") || "null") as { day: string; pages: string[] } | null;
    const day = today();
    const pages = raw?.day === day ? raw.pages : [];
    const res = { reader: !pages.includes(page), visitor: pages.length === 0 };
    if (res.reader) localStorage.setItem("journeys-seen", JSON.stringify({ day, pages: [...pages, page].slice(-200) }));
    return res;
  } catch { return { reader: false, visitor: false }; }
}

export function countVisit(page: string) {
  if (!import.meta.env.PROD || typeof window === "undefined") return;
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || navigator.webdriver) return;
  if (new URLSearchParams(location.search).has("embed")) return;
  // an editor reading their own site doesn't count
  try { if (Object.keys(localStorage).some(k => k.startsWith("sb-") && k.endsWith("-auth-token"))) return; } catch { /* private mode */ }
  const { repo, configured } = useBackend();
  if (!configured) return;
  const s = seen(page);
  void repo.recordView(page, s.reader, s.visitor);
}
