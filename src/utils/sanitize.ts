import createDOMPurify, { type WindowLike } from "dompurify";

/*
 * Rich text in this app is a deliberately tiny HTML subset. Everything that reaches v-html,
 * and everything saved by the editor, goes through these functions — on save AND on render,
 * so a bad row in the database still can't inject script.
 */

/** Story text: emphasis, line breaks and links only. */
const INLINE = { ALLOWED_TAGS: ["b", "strong", "i", "em", "br", "a"], ALLOWED_ATTR: ["href"] };

/** Travel notes: also short lists, sub-headings and the "tip" aside. */
const NOTES = {
  ALLOWED_TAGS: ["b", "strong", "i", "em", "br", "a", "p", "ul", "ol", "li", "h4", "aside", "span"],
  ALLOWED_ATTR: ["href", "class", "target", "rel"],
};

const SAFE_URL = /^(https?:|mailto:|tel:|#|\/)/i;

/** Classes that survive sanitizing: travel-note styles, and paragraph alignment / size / font (About page). */
export const PARAGRAPH_STYLES = { align: ["al-center", "al-right"], size: ["sz-s", "sz-l", "sz-xl"], font: ["f-hand"] } as const;
const KNOWN_CLASSES: string[] = ["tip", "tip-label", "note-link", ...PARAGRAPH_STYLES.align, ...PARAGRAPH_STYLES.size, ...PARAGRAPH_STYLES.font];

type Purifier = ReturnType<typeof createDOMPurify>;
let purifier: Purifier | null = null;

function get(): Purifier {
  if (!purifier) {
    if (typeof window === "undefined") throw new Error("sanitize: call useWindow(jsdomWindow) first outside the browser");
    useWindow(window);
  }
  return purifier as Purifier;
}

/** Node scripts pass a jsdom window; the browser uses its own. */
export function useWindow(win: WindowLike): void {
  purifier = createDOMPurify(win);
  purifier.addHook("afterSanitizeAttributes", node => {
    if (node.tagName === "A") {
      const href = node.getAttribute("href") || "";
      if (!SAFE_URL.test(href.trim())) node.removeAttribute("href");
      if (/^https?:/i.test(href)) { node.setAttribute("target", "_blank"); node.setAttribute("rel", "noopener noreferrer"); }
    }
    if (node.hasAttribute("class")) {
      // only the classes the notes stylesheet knows about
      const keep = (node.getAttribute("class") || "").split(/\s+/).filter(c => KNOWN_CLASSES.includes(c));
      if (keep.length) node.setAttribute("class", keep.join(" ")); else node.removeAttribute("class");
    }
  });
}

export const sanitizeInline = (html: string): string => String(get().sanitize(html ?? "", INLINE));
export const sanitizeNotes = (html: string): string => String(get().sanitize(html ?? "", NOTES));

/** A route drawing is kept only if its path is plain move/line/close numbers — nothing that could carry markup. */
export function safeRoute<T extends { viewBox: string; d: string }>(r: T | undefined): T | undefined {
  if (!r) return undefined;
  return /^[\d.\s-]+$/.test(r.viewBox) && /^[MLZ\d.\s,-]+$/.test(r.d) && r.d.length < 200_000 ? r : undefined;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** Travel Notes text typed as plain text (no tags): blank lines → paragraphs, lines starting "- " or "• " → a list,
 *  other line breaks kept. Text that already has HTML tags is returned as it is. */
export function notesText(text: string): string {
  const t = String(text ?? "").replace(/\r\n?/g, "\n");
  if (/<\/?[a-z][^>]*>/i.test(t)) return t;
  const out: string[] = [];
  for (const block of t.split(/\n\s*\n/)) {
    const lines = block.split("\n").map(l => l.trim()).filter(Boolean);
    let para: string[] = [], items: string[] = [];
    const flush = () => {
      if (para.length) out.push(`<p>${para.map(esc).join("<br>")}</p>`);
      if (items.length) out.push(`<ul>${items.map(i => `<li>${esc(i)}</li>`).join("")}</ul>`);
      para = []; items = [];
    };
    for (const l of lines) {
      const m = /^[-•*]\s+(.*)$/.exec(l);
      if (m) { if (para.length) flush(); items.push(m[1]); }
      else { if (items.length) flush(); para.push(l); }
    }
    flush();
  }
  return out.join("");
}

/** Plain text (for alt, titles, meta tags). */
export function toText(html: string): string {
  return sanitizeInline(html).replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').trim();
}

/** Escape text for an HTML attribute or text node built as a string (prerender). */
export const escapeHtml = (s: string): string =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Keep "ๆ" on the same line as the word it repeats (Thai typesetting). */
export const thaiNbsp = (html: string): string => html.replace(/ ๆ/g, " ๆ");

/** Links people can follow: web, phone and e-mail only (no javascript:, data:, …). */
export const safeHref = (href: string): string => (/^(https?:\/\/|tel:|mailto:)/i.test((href || "").trim()) ? href.trim() : "");
/** Map frames may only show Google Maps embeds (Google's own embed link, or a map of coordinates built by mapEmbedOf). */
export const safeMapEmbed = (src: string): string => {
  const s = (src || "").trim();
  return /^https:\/\/(www\.)?google\.com\/maps\/embed\?/i.test(s) || /^https:\/\/www\.google\.com\/maps\?q=-?\d+(\.\d+)?,-?\d+(\.\d+)?&z=\d+&output=embed$/.test(s) ? s : "";
};
/** "18.36, 98.47", or a Google Maps link that has them (…/@18.36,98.47,15z, ?q=18.36,98.47) → [lat, lng]. */
export function coordsOf(s: string): [number, number] | null {
  const m = (s || "").match(/(?<![\d.])(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  if (!m) return null;
  const [lat, lng] = [Number(m[1]), Number(m[2])];
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lat, lng] : null;
}
/**
 * What a place's map frame shows: its embed link (on its own, or inside the <iframe> code Google gives
 * under Share → Embed a map), otherwise a map of its coordinates. "" when neither is usable.
 */
export function mapEmbedOf(p: { embed: string; coordinates: string }): string {
  const raw = (p.embed || "").match(/src\s*=\s*["']([^"']+)["']/i)?.[1]?.replace(/&amp;/g, "&") ?? p.embed;
  const embed = safeMapEmbed(raw);
  if (embed) return embed;
  const c = coordsOf(p.coordinates) || coordsOf(p.embed);
  return c ? `https://www.google.com/maps?q=${c[0]},${c[1]}&z=14&output=embed` : "";
}
