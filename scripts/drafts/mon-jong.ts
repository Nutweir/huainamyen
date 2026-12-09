/*
 * Mon Jong (ม่อนจอง, 7–8 Dec 2026) as a draft trip, built from the author's diary in Markdown.
 * The words come from the diary as written (only **bold** → <b>); this file adds structure only:
 * days, moments, and empty photo slots that say which picture belongs where. No photos are chosen
 * here — the author fills each slot from the phone in /admin.
 *
 * Diary shape: "# DAY 0N — title" + "*subtitle*" starts a day, "## A — B" a moment (time A, title B),
 * "> …" a highlighted line, a fully bold line a highlighted line too. Before DAY 01 come the intro,
 * prologue and preparation; "# Epilogue" and its "##" parts go at the end of the last day, and its
 * last part ("แล้วเจอกัน…") becomes the closing pages.
 */
import type { Block, BlockDataMap, Mood, TripBundle, TripDay } from "../../src/types/content";
import { emptyBundle, newBlock, newDay } from "../../src/services/factory";

type Slot = BlockDataMap["placeholder"];
/** Where a slot goes: before/after the block whose text contains `at`. */
interface SlotPlan { at: string; where: "before" | "after"; slot: Slot }

const slot = (label: string, o: Partial<Slot> = {}): Slot => ({ label, layout: "", position: "", ...o });

/** Photo/video slots per chapter. A slot takes as many photos as the author wants; none is a fixed count. */
export const SLOTS: SlotPlan[] = [
  // Prologue — Polaroid
  { at: "จนกระทั่งปีนี้ ตอนที่ผมเดินทางไปน้ำตกห้วยน้ำเย็น", where: "before", slot: slot("เพิ่มภาพจากทริปห้วยน้ำเย็น ที่ได้รู้จักพี่ ๆ สายเดินป่า", { layout: "polaroid", position: "right" }) },
  // เตรียมตัว — Collage
  { at: "ช่วงก่อนเดินทางผมออกกำลังกาย", where: "after", slot: slot("เพิ่มภาพอุปกรณ์ เต็นท์ ถุงนอน กระเป๋า และการออกกำลังกาย", { setLayout: "collage" }) },
  // 03:30 — Film strip
  { at: "รู้ตัวอีกทีถึงอมก๋อยแล้วครับ", where: "after", slot: slot("เพิ่มภาพบรรยากาศการเดินทางตอนเช้ามืด", { setLayout: "film-strip" }) },
  // 06:35 — Single photo
  { at: "เราแวะพัก ซื้อของกันสักแป๊บ", where: "after", slot: slot("เพิ่มภาพบรรยากาศจุดพักที่อมก๋อย", { layout: "inline", setLayout: "two-column" }) },
  // 08:10 — Polaroid
  { at: "เรามาถึงจุดเช็กรายชื่อประมาณ 08:10", where: "before", slot: slot("เพิ่มภาพตราประทับและลายเซ็นเจ้าหน้าที่", { layout: "polaroid", position: "left" }) },
  // 09:38 — Photo spread / video
  { at: "ระบมกันก่อนเริ่มเดินขึ้นดอย", where: "after", slot: slot("เพิ่มภาพหรือคลิปรถ 4x4 และเส้นทางไปจุดเริ่มเดิน", { layout: "wide", setLayout: "two-column", accept: "any" }) },
  // 11:24 — Wide
  { at: "ก่อนเดินก็ถ่ายรูปร่วมกันกับทุกคนในทริปครับ", where: "after", slot: slot("เพิ่มภาพถ่ายร่วมกันทั้งกลุ่มก่อนเริ่มเดิน", { layout: "wide", setLayout: "two-column" }) },
  // ระหว่างทาง — Collage
  { at: "เดี๋ยวปักตะกร้าให้ไปตำกันครับ", where: "after", slot: slot("เพิ่มภาพธรรมชาติระหว่างทาง และภาพแบกเป้ 15 กิโลกรัม", { setLayout: "collage" }) },
  // พักเติมพลัง — Diary photo
  { at: "เดินกันมาสักพักก็ถึงเวลาพักเติมพลัง", where: "before", slot: slot("เพิ่มภาพข้าวเหนียว หมูทอด และไข่", { layout: "diary-photo", position: "right" }) },
  // 13:10 — Full width / video
  { at: "พอเห็นด้วยตาตัวเองก็เข้าใจเลยครับว่าทำไมถึงชื่อเนินหมาหอบ", where: "after", slot: slot("เพิ่มภาพหรือวิดีโอช่วงขึ้นเนินหมาหอบ", { layout: "full", setLayout: "film-strip", accept: "any" }) },
  // 13:43 — Photo spread
  { at: "พอไปถึงก็เริ่มกางเต็นท์", where: "after", slot: slot("เพิ่มภาพกางเต็นท์และบรรยากาศที่พัก", { setLayout: "two-column" }) },
  // 15:00 — Gallery
  { at: "ได้รูปสวย ๆ กลับมาเยอะมาก", where: "after", slot: slot("เพิ่มภาพถ่ายร่วมกับเพื่อนเดินทาง และภาพบุคคล", { setLayout: "gallery" }) },
  // Golden hour — Full bleed / video
  { at: "ไม่ว่าจะหันกล้องไปทางไหนก็สวยไปหมด", where: "after", slot: slot("เพิ่มภาพทุ่งหญ้าสีทองยามเย็น (หรือคลิป)", { layout: "full", setLayout: "gallery", accept: "any" }) },
  // มื้อเย็น — Collage
  { at: "ร้านดังชิดซ้ายไปเลย", where: "after", slot: slot("เพิ่มภาพชาบูและบรรยากาศร่วมโต๊ะ", { setLayout: "collage" }) },
  // Nightfall — Full bleed
  { at: "ดวงดาวเต็มฟ้ากับอากาศเย็นจับใจ", where: "after", slot: slot("เพิ่มภาพดวงดาวและท้องฟ้ายามค่ำคืน", { layout: "full", setLayout: "gallery" }) },
  // 04:30 — Film strip, and the coffee
  { at: "เราตื่นกันตั้งแต่ประมาณ 04:30", where: "after", slot: slot("เพิ่มภาพบรรยากาศก่อนพระอาทิตย์ขึ้น", { setLayout: "film-strip" }) },
  { at: "พี่ ๆ ในทริปก็มีการแจกกาแฟ", where: "before", slot: slot("เพิ่มภาพกาแฟยามเช้าที่ผาหัวสิงห์", { layout: "polaroid", position: "left" }) },
  // ผาหัวสิงห์ — Full bleed / gallery
  { at: "เหมือนมีใครสักคนกำลังกำกับแสง", where: "after", slot: slot("เพิ่มภาพแสงแรกของวันที่ผาหัวสิงห์", { layout: "full", setLayout: "gallery" }) },
  // ผาหลังวาฬ — portrait + cinematic clip
  { at: "เป็นอีกมุมที่มีเอกลักษณ์มาก แนวสันเขา", where: "after", slot: slot("เพิ่มภาพบุคคลบนผาหลังวาฬ", { layout: "spotlight", setLayout: "two-column" }) },
  { at: "มาถึงทั้งทีก็ต้องมีคลิปเดินเท่ ๆ", where: "after", slot: slot("เพิ่มคลิปเดินบนผาหลังวาฬ", { accept: "video" }) },
  // มื้อเช้า — Collage
  { at: "อร่อยเหมือนเดิมครับ", where: "after", slot: slot("เพิ่มภาพมื้อเช้าและบรรยากาศเก็บเต็นท์", { setLayout: "collage" }) },
  // ก่อนลงดอย — Wide
  { at: "ถ่ายรูปร่วมกันก่อนเริ่มเดินทางลงดอย", where: "after", slot: slot("เพิ่มภาพถ่ายร่วมกันก่อนลงดอย", { layout: "wide", setLayout: "two-column" }) },
];

/** Background colour per moment, keyed by its time label. */
const MOODS: Record<string, Mood> = {
  Prologue: "notes", "ก่อนออกเดินทาง": "notes", "03:30": "night", "06:35": "dawn", "08:10": "morning", "09:38": "morning",
  "11:24": "day", "ระหว่างทาง": "forest", "13:10": "day", "13:43": "day", "15:00": "day", "Golden Hour": "golden",
  Dinner: "dusk", Nightfall: "night", "04:30": "night", Sunrise: "dawn", "ผาหลังวาฬ": "morning", Breakfast: "morning",
  "The Way Back": "day", Epilogue: "evening",
};

const bold = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
const isAllBold = (s: string) => /^\*\*[^*]+\*\*$/.test(s);
const anchor = (day: number, time: string, n: number) => (!day ? (n === 1 ? "prologue" : "before-trip") : `d${day}-${/^\d\d:\d\d$/.test(time) ? time.replace(":", "") : `m${n}`}`);
const textOf = (b: Block) => ("html" in b.data ? String(b.data.html) : "");

/** One "##"/"#" heading line → [time, title]. */
function split(line: string): [string, string] {
  const i = line.indexOf(" — ");
  return i < 0 ? ["", line.trim()] : [line.slice(0, i).trim(), line.slice(i + 3).trim()];
}

export function buildMonJong(markdown: string): TripBundle {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n").map(l => l.replace(/\s+$/, ""));
  const bundle = emptyBundle({ title: "Mon Jong", slug: "mon-jong", startDate: "2026-12-07", endDate: "2026-12-08", location: "ม่อนจอง · อมก๋อย · เชียงใหม่" });
  const t = bundle.trip;
  Object.assign(t, {
    titleLocal: "ม่อนจอง", durationLabel: "2 Days / 1 Night", status: "draft", showPlaceholders: true,
    companions: "ทุลักทุเลทริป", tags: ["hiking", "mountain", "camping"],
    coverMeta: [["Location", "ม่อนจอง · อมก๋อย"], ["Date", "07–08.12.2026"], ["With", "ทุลักทุเลทริป"], ["Theme", "Beyond the Comfort Zone"]],
  });

  // ── title block: "# title", "*subtitle*", date line, byline, "> quote", intro paragraph ──
  const firstH2 = lines.findIndex(l => l.startsWith("## "));
  const head = lines.slice(0, firstH2);
  const h1 = head.find(l => l.startsWith("# "))!.slice(2).trim();
  const quote = head.find(l => l.startsWith("> "))!.slice(2).trim();
  const intro = head.filter(l => l && !/^(#|\*|>|\d|ร่วมเดินทาง|บันทึกโดย)/.test(l)).join(" ");
  t.seoTitle = h1;
  t.summary = intro;
  t.seoDescription = intro;
  const q = quote.split(" ก็");
  t.epigraph = q.length === 2 ? [q[0], `ก็${q[1]}`] : [quote];

  // ── body ──
  const days: TripDay[] = [];
  let day: TripDay | null = null;
  const before: Block[] = []; // prologue + preparation, until DAY 01 begins
  let epilogue = false, ending = false, moments = 0;
  const endLines: string[][] = [];
  let para: string[] = [];
  const out = () => (day ? day.blocks : before);
  const flush = () => {
    if (!para.length) return;
    const text = para.join(" ");
    para = [];
    if (ending) { endLines.push([bold(text)]); return; }
    out().push(isAllBold(text) ? newBlock("thought", { html: bold(text), size: "" }) : newBlock("paragraph", { html: bold(text) }));
  };

  for (let i = firstH2; i < lines.length; i++) {
    const l = lines[i];
    if (!l.trim()) { flush(); continue; }
    if (l === "---" || /^\*(End of Journal|Journeys by)/.test(l)) { flush(); continue; }
    if (/^# DAY \d+/i.test(l)) {
      flush();
      const [, title] = split(l.slice(2));
      const n = days.length + 1;
      day = newDay(n, n === 1 ? t.startDate : t.endDate);
      day.mood = n === 1 ? "morning" : "dawn";
      day.route = n === 1 ? ["เชียงใหม่", "อมก๋อย", "บ้านมูเซอ", "ม่อนจอง"] : ["ผาหัวสิงห์", "ผาหลังวาฬ", "ม่อนจอง", "เชียงใหม่"];
      const sub = lines[i + 2]?.match(/^\*(.+)\*$/);
      if (sub) { day.blocks.push(newBlock("mark", { text: sub[1] })); i += 2; }
      day.blocks.push(newBlock("heading", { html: title }));
      if (n === 1) day.blocks.push(...before);
      days.push(day);
      continue;
    }
    if (/^# Epilogue/i.test(l)) {
      flush();
      epilogue = true;
      const [, title] = split(l.slice(2));
      day!.blocks.push(newBlock("event", { anchor: "epilogue", time: "Epilogue", title, mood: MOODS.Epilogue, quietTitle: false }));
      continue;
    }
    if (l.startsWith("## ")) {
      flush();
      const [time, title] = split(l.slice(3));
      if (epilogue) {
        if (/แล้วเจอกันในการเดินทางครั้งต่อไป/.test(l)) { ending = true; bundle.ending = { heading: "Epilogue", prelude: [], title: l.slice(3).trim(), stanzas: [], signoff: "", photo: null }; continue; }
        day!.blocks.push(newBlock("heading", { html: l.slice(3).trim() }));
        continue;
      }
      moments++;
      out().push(newBlock("event", { anchor: anchor(day ? day.dayNumber : 0, time, moments), time, title, mood: MOODS[time] ?? null, quietTitle: false }));
      continue;
    }
    if (l.startsWith("> ")) { flush(); if (ending) endLines.push([l.slice(2)]); else out().push(newBlock("thought", { html: bold(l.slice(2)), size: "" })); continue; }
    para.push(l.replace(/\s{2,}$/, "").trim());
  }
  flush();
  if (!day || days.length !== 2) throw new Error(`expected 2 days, found ${days.length}`);
  if (bundle.ending) {
    // the last bold line is the handwritten sign-off; everything before it is the closing verse
    const last = endLines.pop()!;
    bundle.ending.signoff = last[0].replace(/<\/?b>/g, "");
    bundle.ending.stanzas = endLines;
  }
  bundle.days = days;

  // ── photo slots ──
  for (const p of SLOTS) {
    const d = days.find(x => x.blocks.some(b => textOf(b).includes(p.at)));
    if (!d) throw new Error(`slot anchor not found: ${p.at}`);
    const i = d.blocks.findIndex(b => textOf(b).includes(p.at));
    d.blocks.splice(p.where === "before" ? i : i + 1, 0, newBlock("placeholder", p.slot));
  }
  return bundle;
}
