/*
 * Put a new trip into Supabase as a DRAFT (never published) — runs in YOUR terminal only:
 *
 *   npm run draft:mon-jong -- "C:\path\to\mon-jong-travel-diary.md"            # asks e-mail + password (hidden)
 *   npm run draft:mon-jong -- "C:\path\to\diary.md" --out mon-jong.json        # just write the JSON, no sign-in
 *
 * Signs in as the owner like seed-supabase (RLS applies, no service-role key) and refuses if a trip with
 * the same link (slug) already exists, so it can never overwrite one. Readers see nothing: the trip
 * stays a draft until you press Publish in /admin.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { JSDOM } from "jsdom";
import { createClient } from "@supabase/supabase-js";
import { createInterface } from "node:readline";
import { useWindow } from "../src/utils/sanitize";
import { SupabaseRepository } from "../src/services/supabase/SupabaseRepository";
import { buildMonJong } from "./drafts/mon-jong";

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

async function main() {
  const args = process.argv.slice(2);
  const src = args.find(a => !a.startsWith("--"));
  const outAt = args.indexOf("--out");
  if (!src) throw new Error("Give the diary file: npm run draft:mon-jong -- <diary.md>");
  useWindow(new JSDOM("").window as never);
  const bundle = buildMonJong(readFileSync(src, "utf8"));
  const blocks = bundle.days.reduce((n, d) => n + d.blocks.length, 0);
  const slots = bundle.days.reduce((n, d) => n + d.blocks.filter(b => b.type === "placeholder").length, 0);
  console.log(`• ${bundle.trip.slug}: ${bundle.days.length} days, ${blocks} blocks, ${slots} photo slots (+ cover and closing photo)`);
  if (outAt >= 0) { writeFileSync(args[outAt + 1], JSON.stringify(bundle, null, 2)); console.log(`✓ wrote ${args[outAt + 1]}`); return; }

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
    if (await repo.isSlugTaken(bundle.trip.slug)) throw new Error(`A trip at /journeys/${bundle.trip.slug} already exists — nothing changed`);

    const t = bundle.trip;
    const id = await repo.createTrip({ title: t.title, slug: t.slug, startDate: t.startDate, endDate: t.endDate, location: t.location });
    const { savedAt } = await repo.loadTrip(id);
    await repo.saveTrip({ ...bundle, trip: { ...t, id, status: "draft", publishedVersionId: null, publishedAt: null } }, savedAt);

    const check = (await repo.loadTrip(id)).bundle;
    const got = check.days.reduce((n, d) => n + d.blocks.length, 0);
    if (got !== blocks) throw new Error(`saved ${got} blocks, expected ${blocks}`);
    if (check.trip.status !== "draft") throw new Error(`status is ${check.trip.status}, expected draft`);
    console.log(`✓ draft saved — open /admin/trips/${id}`);
  } finally { await sb.auth.signOut(); }
}

main().catch(e => { console.error(`✗ ${(e as Error).message}`); process.exit(1); });
