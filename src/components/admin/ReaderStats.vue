<script setup lang="ts">
/*
 * ผู้อ่าน: how many people read the site, from the add-only counter (record_view).
 * "Readers" counts each browser once per page per day; "views" counts every opening.
 */
import { computed, onMounted, ref, watch } from "vue";
import type { TripSummary } from "@/types/content";
import type { ViewCount } from "@/services/repository";
import { useBackend } from "@/services";

const props = defineProps<{ trips: TripSummary[] }>();
const { repo } = useBackend();
const RANGES = [[7, "7 วัน"], [30, "30 วัน"], [90, "90 วัน"]] as const;
const range = ref<number>(30);
const rows = ref<ViewCount[] | null>([]);
const loading = ref(true);
const error = ref("");

const bkk = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
const days = computed(() => {
  const out: string[] = [];
  const now = Date.now();
  for (let i = range.value - 1; i >= 0; i--) out.push(bkk(new Date(now - i * 864e5)));
  return out;
});
async function load() {
  loading.value = true; error.value = "";
  try { rows.value = await repo.viewStats(days.value[0]); }
  catch (e) { error.value = (e as Error).message; }
  finally { loading.value = false; }
}
onMounted(load);
watch(range, load);

const site = computed(() => new Map((rows.value || []).filter(r => r.page === "*").map(r => [r.day, r])));
const series = computed(() => days.value.map(d => ({ day: d, readers: site.value.get(d)?.readers || 0, views: site.value.get(d)?.views || 0 })));
const totals = computed(() => series.value.reduce((a, s) => ({ readers: a.readers + s.readers, views: a.views + s.views }), { readers: 0, views: 0 }));
const todayRow = computed(() => series.value[series.value.length - 1]);
const max = computed(() => Math.max(1, ...series.value.map(s => s.readers)));
// a round top for the axis: 1, 2, 5, 10, 20, 50…
const top = computed(() => { const m = max.value; const p = 10 ** Math.floor(Math.log10(m)); return [1, 2, 5, 10].map(k => k * p).find(v => v >= m)!; });

const names: Record<string, string> = { home: "หน้าแรก", journeys: "บันทึกทั้งหมด", about: "เกี่ยวกับผู้เขียน" };
const titleOf = (page: string) => names[page] || props.trips.find(t => t.slug === page)?.title || page;
const pages = computed(() => {
  const m = new Map<string, { readers: number; views: number }>();
  for (const r of rows.value || []) {
    if (r.page === "*") continue;
    const a = m.get(r.page) || { readers: 0, views: 0 };
    a.readers += r.readers; a.views += r.views; m.set(r.page, a);
  }
  return [...m].map(([page, v]) => ({ page, name: titleOf(page), trip: !names[page], ...v })).sort((a, b) => b.readers - a.readers || b.views - a.views);
});
const fmtDay = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("th-TH", { day: "numeric", month: "short" });
const hover = ref<number | null>(null);
const W = 640, H = 160, PAD = 28;
const bw = computed(() => (W - PAD) / series.value.length);
const y = (v: number) => H - (v / top.value) * (H - 12);
</script>

<template>
  <section class="card grid gap-4 p-4" aria-labelledby="rs-h">
    <div class="flex flex-wrap items-center gap-3">
      <h2 id="rs-h" class="font-display text-lg">ผู้อ่าน</h2>
      <div class="ml-auto flex gap-1" role="group" aria-label="ช่วงเวลา">
        <button v-for="[n, l] in RANGES" :key="n" type="button" class="chip border border-rule" :class="range === n ? 'bg-ink text-white' : 'bg-white'" :aria-pressed="range === n" @click="range = n">{{ l }}</button>
      </div>
    </div>
    <p v-if="error" class="text-danger" role="alert">โหลดจำนวนผู้อ่านไม่ได้: {{ error }}</p>
    <p v-else-if="rows === null" class="text-sm text-earth" role="status">ยังไม่ได้เปิดตัวนับผู้อ่านในฐานข้อมูล — รันไฟล์ supabase/migrations/20261213000001_page_views.sql ใน Supabase SQL Editor ก่อน</p>
    <p v-else-if="loading" class="text-muted">กำลังโหลด…</p>
    <template v-else>
      <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div><p class="text-sm text-muted">ผู้อ่านวันนี้</p><p class="font-display text-3xl">{{ todayRow.readers.toLocaleString() }}</p></div>
        <div><p class="text-sm text-muted">เปิดอ่านวันนี้</p><p class="font-display text-3xl">{{ todayRow.views.toLocaleString() }}</p></div>
        <div><p class="text-sm text-muted">ผู้อ่าน {{ range }} วัน</p><p class="font-display text-3xl text-forest">{{ totals.readers.toLocaleString() }}</p></div>
        <div><p class="text-sm text-muted">เปิดอ่าน {{ range }} วัน</p><p class="font-display text-3xl">{{ totals.views.toLocaleString() }}</p></div>
      </div>

      <figure class="m-0">
        <figcaption class="mb-1 text-xs text-muted">ผู้อ่านต่อวัน</figcaption>
        <div class="relative">
          <svg :viewBox="`0 0 ${W} ${H + 22}`" class="w-full" role="img" :aria-label="`กราฟผู้อ่านต่อวัน ${range} วันล่าสุด รวม ${totals.readers} คน`" @mouseleave="hover = null">
            <g class="text-[#d9d2c4]" stroke="currentColor" stroke-width="1">
              <line :x1="PAD" :x2="W" :y1="y(0)" :y2="y(0)" />
              <line :x1="PAD" :x2="W" :y1="y(top)" :y2="y(top)" stroke-dasharray="2 4" />
            </g>
            <text :x="PAD - 6" :y="y(top) + 4" text-anchor="end" class="fill-[#8a8174] text-[11px]">{{ top }}</text>
            <text :x="PAD - 6" :y="y(0) + 4" text-anchor="end" class="fill-[#8a8174] text-[11px]">0</text>
            <g v-for="(s, i) in series" :key="s.day">
              <path
                v-if="s.readers"
                :d="`M${PAD + i * bw + 1},${y(0)} V${y(s.readers) + 4} q0,-4 4,-4 H${PAD + (i + 1) * bw - 5} q4,0 4,4 V${y(0)} Z`"
                class="fill-forest" :opacity="hover === null || hover === i ? 1 : .45"
              />
              <rect :x="PAD + i * bw" :y="0" :width="bw" :height="H" fill="transparent" @mouseenter="hover = i" @focus="hover = i" />
            </g>
            <text :x="PAD" :y="H + 16" class="fill-[#8a8174] text-[11px]">{{ fmtDay(series[0].day) }}</text>
            <text :x="W" :y="H + 16" text-anchor="end" class="fill-[#8a8174] text-[11px]">วันนี้</text>
          </svg>
          <div v-if="hover !== null" class="pointer-events-none absolute top-0 rounded-md border border-rule bg-white px-2 py-1 text-xs shadow" :style="{ left: `${Math.min(80, ((PAD + hover * bw) / W) * 100)}%` }">
            <b>{{ fmtDay(series[hover].day) }}</b> · ผู้อ่าน {{ series[hover].readers }} · เปิดอ่าน {{ series[hover].views }}
          </div>
        </div>
      </figure>

      <div>
        <h3 class="mb-1 text-sm font-medium">แยกตามหน้า ({{ range }} วัน)</h3>
        <p v-if="!pages.length" class="text-sm text-muted">ยังไม่มีคนเข้ามาอ่านในช่วงนี้</p>
        <table v-else class="w-full text-sm">
          <thead><tr class="text-left text-xs text-muted"><th class="py-1 font-normal">หน้า</th><th class="py-1 text-right font-normal">ผู้อ่าน</th><th class="py-1 text-right font-normal">เปิดอ่าน</th></tr></thead>
          <tbody class="divide-y divide-[#f0ebe1]">
            <tr v-for="p in pages" :key="p.page">
              <td class="py-1.5"><a v-if="p.trip" :href="`/journeys/${p.page}`" target="_blank" rel="noopener" class="hover:underline">{{ p.name }}</a><span v-else class="text-muted">{{ p.name }}</span></td>
              <td class="py-1.5 text-right tabular-nums">{{ p.readers.toLocaleString() }}</td>
              <td class="py-1.5 text-right tabular-nums">{{ p.views.toLocaleString() }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="text-xs text-muted">ผู้อ่าน = นับเบราว์เซอร์ละครั้งต่อหน้าต่อวัน · ไม่นับตอนคุณล็อกอินอยู่ · ไม่เก็บ IP หรือข้อมูลส่วนตัวของผู้อ่าน</p>
    </template>
  </section>
</template>
