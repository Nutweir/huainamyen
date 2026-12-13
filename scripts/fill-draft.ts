/*
 * Photos and clips for a DRAFT trip, from files prepared on this computer — runs in YOUR terminal only:
 *
 *   npm run draft:fill -- pull mon-jong <out.json>     # the draft as it is now, read only
 *   npm run draft:fill -- apply mon-jong <plan.json>   # upload the plan's files, put them in the draft's empty slots
 *   npm run draft:fill -- v2 mon-jong <backup.json>    # Mon Jong Version 2 words into the draft (saves the draft as it was first)
 *   npm run draft:fill -- route mon-jong <route.json>  # the walked route drawing for the Travel Notes header ({viewBox, d, stats, note})
 *
 * Signs in as the owner (asks e-mail + password, hidden; RLS applies, no service-role key). `apply`:
 *   - stops if the draft changed since `pull` (the plan says which save it was made from),
 *   - only fills slots that are still empty, and sets the cover / closing photo only if they are still empty,
 *   - never deletes or replaces a photo (an "existing" pick may move one out of a set into its slot),
 *   - never publishes: readers see nothing until you press Publish.
 *
 * Plan (written by hand or a tool):
 *   { "slug": "mon-jong", "basedOn": "<savedAt from pull>",
 *     "uploads": [ { "key": "a", "kind": "image", "main": "x.webp", "variants": { "500": "x-500.webp", "1000": "x-1000.webp" },
 *                    "original": "x.jpg", "width": 1500, "height": 2000, "taken": { "date": "2026-12-07", "time": "17:27" }, "alt": "…" },
 *                  { "key": "v", "kind": "video", "file": "v.mp4", "poster": "v.webp", "width": 1080, "height": 1920, "alt": "…" } ],
 *                  { "key": "h", "kind": "existing", "id": "<media id already in the trip>", "moveOutOfSets": true } ],
 *     "slots": [ { "blockId": "<empty slot id, or a photo set with a waiting spot>", "keys": ["a", "b"] } ],
 *     "cover": "a", "ending": "b" }
 *   A slot entry may also name a photo set that has no waiting spot, with "add": "start" | "end" — the photos join it there.
 *   "newSets": [{ "after": blockId, "layout": "film-strip", "keys": [...] }] puts a new photo set right after that block.
 *   "replaceCover": true changes the cover even when one is set (the old cover stays in the library).
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { JSDOM } from "jsdom";
import { createClient } from "@supabase/supabase-js";
import { createInterface } from "node:readline";
import { safeRoute, useWindow } from "../src/utils/sanitize";
import { SupabaseRepository } from "../src/services/supabase/SupabaseRepository";
import { addToSet, fillSlotBlock } from "../src/services/slots";
import { isPlaceholder } from "../src/types/content";
import { rewriteMonJong } from "./drafts/mon-jong-v2";
import type { MediaAsset, SetLayout, TripRoute } from "../src/types/content";
import { uid } from "../src/utils/format";
import type { PreparedImage, PreparedVideo } from "../src/services/files";

function loadEnv(file: string): Record<string, string> {
  if (!existsSync(file)) return {};
  return Object.fromEntries(readFileSync(file, "utf8").split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).trim()]; }));
}
const env = { ...loadEnv(".env.production"), ...loadEnv(".env"), ...loadEnv(".env.local"), ...process.env } as Record<string, string | undefined>;

async function askCredentials(): Promise<{ email: string; password: string }> {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY === true });
  const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
  const write = out._writeToOutput.bind(rl);
  let hide = false;
  out._writeToOutput = (str: string) => { if (!hide) write(str); else if (!/[\r\n]/.test(str)) out.output.write("*"); };
  const lines = rl[Symbol.asyncIterator]();
  const next = async (prompt: string) => { process.stdout.write(prompt); const r = await lines.next(); return r.done ? "" : String(r.value).trim(); };
  try {
    const email = env.SEED_EMAIL || (await next("Owner e-mail: "));
    hide = true;
    const password = env.SEED_PASSWORD || (await next("Password (hidden): "));
    process.stdout.write("\n");
    return { email, password };
  } finally { rl.close(); }
}

interface ImageUpload { key: string; kind: "image"; main: string; variants: Record<string, string>; original: string; width: number; height: number; taken: { date: string; time: string } | null; alt?: string; caption?: string; focus?: string }
interface VideoUpload { key: string; kind: "video"; file: string; poster: string | null; width: number; height: number; alt?: string; caption?: string }
/** A photo already in this trip, put in a slot too; `moveOutOfSets` takes it out of the photo sets it is in now. */
interface ExistingPick { key: string; kind: "existing"; id: string; moveOutOfSets?: boolean }
interface Plan { slug: string; basedOn: string; uploads: (ImageUpload | VideoUpload | ExistingPick)[]; slots: { blockId: string; keys: string[]; add?: "start" | "end" }[]; newSets?: { after: string; layout: SetLayout; keys: string[] }[]; cover?: string | null; replaceCover?: boolean; ending?: string | null }

const MIME: Record<string, string> = { heic: "image/heic", heif: "image/heif", webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", mp4: "video/mp4", mov: "video/quicktime" };
function fileAt(path: string): File {
  const ext = path.split(".").pop()!.toLowerCase();
  return new File([readFileSync(path)], basename(path), { type: MIME[ext] || "application/octet-stream" });
}
const dims = (u: { width: number; height: number }, edge: number) => {
  const s = Math.min(1, edge / Math.max(u.width, u.height));
  return { width: Math.round(u.width * s), height: Math.round(u.height * s) };
};

async function main() {
  const [cmd, slug, file] = process.argv.slice(2);
  if (!["pull", "apply", "v2", "route"].includes(cmd) || !slug || !file) throw new Error("Use: npm run draft:fill -- pull|apply|v2|route <slug> <file.json>");
  useWindow(new JSDOM("").window as never);
  const plan: Plan | null = cmd === "apply" ? JSON.parse(readFileSync(file, "utf8")) : null;
  if (plan && plan.slug !== slug) throw new Error(`the plan is for ${plan.slug}, not ${slug}`);
  const base = plan ? dirname(resolve(file)) : "";
  const at = (p: string) => resolve(base, p);
  if (plan) for (const u of plan.uploads) for (const p of u.kind === "existing" ? [] : u.kind === "image" ? [u.main, u.original, ...Object.values(u.variants)] : [u.file, ...(u.poster ? [u.poster] : [])]) {
    if (!existsSync(at(p))) throw new Error(`missing file: ${p}`);
  }

  const url = env.VITE_SUPABASE_URL, key = env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local");
  const { email, password } = await askCredentials();
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { error: signInError } = await sb.auth.signInWithPassword({ email, password });
  if (signInError) throw new Error(`Sign-in failed: ${signInError.message}`);
  try {
    const { data: editor } = await sb.rpc("is_editor");
    if (editor !== true) throw new Error("This account is not an owner/editor");
    const repo = new SupabaseRepository(sb, url, "/");
    const trip = (await repo.listTrips()).find(t => t.slug === slug);
    if (!trip) throw new Error(`no trip at /journeys/${slug}`);
    const { bundle, savedAt } = await repo.loadTrip(trip.id);

    if (cmd === "pull") {
      writeFileSync(file, JSON.stringify({ savedAt, bundle }, null, 1));
      const slots = bundle.days.flatMap(d => d.blocks).filter(b => b.type === "placeholder").length;
      console.log(`✓ ${slug}: ${bundle.days.length} days, ${slots} empty slots, cover ${bundle.trip.coverId ? "set" : "empty"} → ${file}`);
      return;
    }

    if (cmd === "v2") {
      if (slug !== "mon-jong") throw new Error("Version 2 is written for mon-jong only");
      if (existsSync(file)) throw new Error(`${file} exists — pick a new backup file name`);
      writeFileSync(file, JSON.stringify({ savedAt, bundle }, null, 1));
      console.log(`  ✓ the draft as it was → ${file}`);
      const next = rewriteMonJong(structuredClone(bundle));
      const count = (b: typeof bundle) => b.days.reduce((n, d) => n + d.blocks.length, 0);
      const at = await repo.saveTrip(next, savedAt);
      console.log(`✓ Version 2 saved to the draft (${count(bundle)} → ${count(next)} blocks, ${next.days.flatMap(d => d.blocks).filter(b => b.type === "placeholder").length} empty slots) at ${at}`);
      console.log(`  readers still see Version 1 until you press Publish in /admin/trips/${trip.id}`);
      return;
    }

    if (cmd === "route") {
      const route = safeRoute(JSON.parse(readFileSync(file, "utf8")) as TripRoute);
      if (!route || !Array.isArray(route.stats)) throw new Error(`${file} is not a route drawing ({viewBox, d, stats, note}) — nothing saved`);
      if (!bundle.notes) throw new Error("this trip has no Travel Notes yet — nothing saved");
      bundle.notes.route = { viewBox: route.viewBox, d: route.d, stats: route.stats.map(([v, l]) => [String(v), String(l)]), note: String(route.note || "") };
      const at = await repo.saveTrip(bundle, savedAt);
      console.log(`✓ route drawing saved to the Travel Notes draft at ${at} — readers see it after you publish`);
      return;
    }

    // "latest" is only for a plan that fills nothing (e.g. a cover change): there are no slots that could have moved
    const coverOnly = !plan!.slots.length && !(plan!.newSets || []).length;
    if (plan!.basedOn === "latest" && !coverOnly) throw new Error('"basedOn": "latest" works only for a plan with no slots or new sets — pull and use savedAt');
    if (plan!.basedOn !== "latest" && savedAt !== plan!.basedOn) throw new Error("the draft changed since the plan was made (someone saved in /admin) — pull again; nothing uploaded");
    const blocks = new Map(bundle.days.flatMap(d => d.blocks).map(b => [b.id, b]));
    const waiting = (b: ReturnType<typeof blocks.get>) => b?.type === "placeholder" || (b?.type === "images" && b.data.items.some(isPlaceholder));
    for (const s of plan!.slots) if (!(s.add ? blocks.get(s.blockId)?.type === "images" : waiting(blocks.get(s.blockId)))) throw new Error(`slot ${s.blockId} is no longer empty — pull again; nothing uploaded`);
    for (const ns of plan!.newSets || []) if (!blocks.has(ns.after)) throw new Error(`block ${ns.after} is not in the draft — pull again; nothing uploaded`);
    for (const u of plan!.uploads) if (u.kind === "existing" && !bundle.media.some(m => m.id === u.id)) throw new Error(`photo ${u.id} is not in this trip`);

    // upload, in plan order
    const media = new Map<string, MediaAsset[]>();
    let n = 0;
    for (const u of plan!.uploads) {
      if (u.kind === "existing") {
        media.set(u.key, [bundle.media.find(m => m.id === u.id)!]);
        if (u.moveOutOfSets) for (const b of blocks.values()) if (b.type === "images") b.data.items = b.data.items.filter(i => isPlaceholder(i) || i.mediaId !== u.id);
        continue;
      }
      const meta: Partial<MediaAsset> = { tripId: bundle.trip.id, alt: u.alt || "", caption: u.caption || "", ...(u.kind === "image" && u.focus ? { focus: u.focus } : {}) };
      let assets: MediaAsset[];
      if (u.kind === "image") {
        const prepared: PreparedImage = {
          kind: "image", original: fileAt(at(u.original)),
          main: { blob: fileAt(at(u.main)), ...dims(u, 2000) },
          variants: Object.entries(u.variants).map(([edge, p]) => ({ edge: Number(edge), blob: fileAt(at(p)), ...dims(u, Number(edge)) })),
          taken: u.taken,
        };
        const a = await repo.uploadImage(prepared, { ...meta, takenDate: u.taken?.date || null, takenTime: u.taken?.time || null });
        assets = [a];
      } else {
        const prepared: PreparedVideo = { kind: "video", original: fileAt(at(u.file)), width: u.width, height: u.height, duration: 0, poster: u.poster ? fileAt(at(u.poster)) : null };
        const v = await repo.uploadVideo(prepared, meta);
        assets = [v];
      }
      media.set(u.key, assets);
      bundle.media.push(...assets);
      console.log(`  ↑ ${++n}/${plan!.uploads.filter(x => x.kind !== "existing").length} ${u.kind} ${basename(u.kind === "image" ? u.original : u.file)}`);
    }

    // into the slots (same place, same id), the cover and the closing photo — only where still empty
    const pick = (keys: string[]) => keys.flatMap(k => { const a = media.get(k); if (!a) throw new Error(`plan uses unknown key ${k}`); return a; });
    let filled = 0;
    for (const s of plan!.slots) {
      const b = blocks.get(s.blockId)!;
      if (s.add && b.type === "images") {
        const have = new Set(b.data.items.map(i => ("mediaId" in i ? i.mediaId : "")));
        const add = pick(s.keys).filter(a => a.kind === "image" && !have.has(a.id)).map(a => ({ mediaId: a.id }));
        b.data.items.splice(s.add === "start" ? 0 : b.data.items.length, 0, ...add);
        if (add.length) filled++;
      } else if (b.type === "images" ? addToSet(b.data.items, pick(s.keys)) > 0 : fillSlotBlock(b, pick(s.keys))) filled++;
    }
    for (const ns of plan!.newSets || []) {
      const day = bundle.days.find(d => d.blocks.some(b => b.id === ns.after))!;
      const items = pick(ns.keys).filter(a => a.kind === "image").map(a => ({ mediaId: a.id }));
      if (!items.length) continue;
      day.blocks.splice(day.blocks.findIndex(b => b.id === ns.after) + 1, 0, { id: uid(), type: "images", data: { items, layout: ns.layout, caption: "", position: "" } });
      filled++;
    }
    if (plan!.cover && (!bundle.trip.coverId || plan!.replaceCover)) bundle.trip.coverId = pick([plan!.cover])[0].id;
    if (plan!.ending && bundle.ending && !bundle.ending.photo) bundle.ending.photo = { mediaId: pick([plan!.ending])[0].id };
    // the trip's status is left as it is: saving changes the working copy only, readers see the last published version

    await repo.saveTrip(bundle, savedAt);
    console.log(`✓ uploaded ${n}, filled ${filled} slots — still a draft; open /admin/trips/${trip.id} to look before publishing`);
  } finally { await sb.auth.signOut(); }
}

main().catch(e => { console.error(`✗ ${(e as Error).message}`); process.exit(1); });
