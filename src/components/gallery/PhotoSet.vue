<script setup lang="ts">
/* Several photos arranged together: two-column, collage, memory-stack, film-strip or gallery. */
import { computed, ref, watch } from "vue";
import type { BlockDataMap, MediaAsset, MediaRef, SetLayout } from "@/types/content";
import { isPlaceholder } from "@/types/content";
import { SET_PRESETS, autoSetLayout, backOfPhoto, resolvePhoto, type ResolvedPhoto } from "@/utils/media";
import { sanitizeInline } from "@/utils/sanitize";
import DiaryImage from "./DiaryImage.vue";
import PhotoCell from "./PhotoCell.vue";

const props = defineProps<{
  data: BlockDataMap["images"];
  media: Map<string, MediaAsset>;
  url: (a: MediaAsset, edge?: number) => string;
  srcset: (a: MediaAsset) => string;
  dayDate: string | null;
  showSlots: boolean;
}>();

type Cell = { kind: "photo"; photo: ResolvedPhoto; ref: MediaRef } | { kind: "slot"; label: string };
const cells = computed<Cell[]>(() => props.data.items.flatMap((x): Cell[] => {
  if (isPlaceholder(x)) return props.showSlots ? [{ kind: "slot", label: x.placeholder }] : [];
  const p = resolvePhoto(x, props.media);
  return p ? [{ kind: "photo", photo: p, ref: x }] : [];
}));
const photos = computed(() => cells.value.filter((c): c is Extract<Cell, { kind: "photo" }> => c.kind === "photo"));
const layout = computed<SetLayout>(() => {
  const n = cells.value.length;
  let l = (props.data.layout || autoSetLayout(n)) as SetLayout;
  if (l === "collage" && n === 2) l = "two-column";
  if (l === "collage" && n > 4) l = "gallery";
  return l;
});
const preset = computed(() => SET_PRESETS[layout.value]);
// One photo left (others hidden or missing): show it on its own instead of a lonely grid cell.
const single = computed(() => (cells.value.length === 1 && photos.value.length === 1 && layout.value !== "film-strip" ? photos.value[0] : null));
const singleLayout = computed(() => (single.value && single.value.photo.asset.width > single.value.photo.asset.height ? "wide" : "portrait"));
const caption = computed(() => sanitizeInline(props.data.caption || ""));
const tiltFor = (i: number, p: ResolvedPhoto) => (layout.value === "memory-stack" ? p.rotation ?? preset.value.tilt![i % preset.value.tilt!.length] : p.rotation);

/* memory-stack: a pile of prints you shuffle like cards. Grab any print (mouse or finger, sideways on
   a phone so the page still scrolls) and toss it: past a short distance it goes to the bottom of the pile,
   otherwise it springs back. A plain click still opens the photo; the button shuffles from the keyboard. */
const SPOTS = [[-24, 0], [22, 9], [-2, 20], [12, 30], [-14, 14], [18, 24]];
const order = ref<number[]>([]);
watch(() => cells.value.length, n => { order.value = Array.from({ length: n }, (_, i) => i); }, { immediate: true });
const stack = computed(() => layout.value === "memory-stack" && cells.value.length > 1);
const toBottom = (i: number) => { order.value = [i, ...order.value.filter(x => x !== i)]; };
function shuffle() { const o = order.value; if (o.length > 1) toBottom(o[o.length - 1]); }
const drag = ref<{ i: number; id: number; x0: number; y0: number; x: number; y: number; lift: boolean } | null>(null);
let moved = false;
const TOSS = 70;
function grab(e: PointerEvent, i: number) {
  if (!stack.value || e.button !== 0) return;
  moved = false;
  drag.value = { i, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0, lift: false };
}
function pull(e: PointerEvent) {
  const d = drag.value;
  if (!d || e.pointerId !== d.id) return;
  d.x = e.clientX - d.x0; d.y = e.clientY - d.y0;
  if (!d.lift && Math.hypot(d.x, d.y) > 6) { d.lift = true; moved = true; (e.currentTarget as HTMLElement).setPointerCapture?.(d.id); }
}
function drop(e: PointerEvent) {
  const d = drag.value;
  if (!d || e.pointerId !== d.id) return;
  if (d.lift && Math.hypot(d.x, d.y) > TOSS) toBottom(d.i);
  drag.value = null;
}
// a drag ends with a click on the photo: don't open it
function swallow(e: MouseEvent) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }
const cellStyle = (i: number, p: ResolvedPhoto) => {
  if (!stack.value) { const t = tiltFor(i, p); return t != null ? { "--tilt": `${t}deg` } : undefined; }
  const spot = order.value.indexOf(i);
  const [dx, dy] = SPOTS[spot % SPOTS.length];
  const d = drag.value?.i === i && drag.value.lift ? drag.value : null;
  return {
    "--tilt": `${tiltFor(spot, p) ?? 0}deg`, "--dx": `${dx}%`, "--dy": `${dy}%`,
    ...(d ? { "--gx": `${d.x}px`, "--gy": `${d.y}px`, "--gr": `${d.x / 18}deg` } : {}),
    zIndex: d ? 50 : spot + 1,
  };
};
// film strip with three or more photos drifts on its own and loops (useDiaryBehaviour.roll); copies make the loop seamless
const copies = computed(() => (layout.value === "film-strip" && photos.value.length >= 3 && cells.value.length === photos.value.length ? 2 : 0));
// film strip: when every photo faces the same way, give all frames the shape most of them have, like a real roll
const frame = computed(() => {
  const ps = photos.value.map(c => c.photo.asset).filter(a => a.width > 0 && a.height > 0);
  if (layout.value !== "film-strip" || ps.length < 2) return null;
  const wide = ps.map(a => a.width > a.height);
  if (wide.some(w => w !== wide[0])) return null;
  const count = new Map<string, number>();
  for (const a of ps) { const r = (a.width / a.height).toFixed(2); count.set(r, (count.get(r) || 0) + 1); }
  const [ratio] = [...count].sort((x, y) => y[1] - x[1])[0];
  return { "--frame": ratio };
});
const lbMeta = (p: ResolvedPhoto) => [backOfPhoto(p, props.dayDate), p.camera].filter(Boolean).join(" · ");
</script>

<template>
  <DiaryImage
    v-if="single"
    :data="{ item: { ...single.ref, ...(data.caption ? { caption: data.caption } : {}) }, layout: singleLayout, position: '', tone: '', reveal: '', besideCount: 3, text: [] }"
    :media="media" :url="url" :srcset="srcset" :day-date="dayDate"
  />
  <figure v-else-if="cells.length" :class="['set', `set--${layout}`, `set--n${Math.min(cells.length, 4)}`, photos.length === 0 && 'set--empty', data.position && `ph--${data.position}`]" data-reveal>
    <div v-if="layout === 'film-strip'" :class="['strip', 'strip--inline', frame && 'strip--even']" :data-copies="copies || undefined" :style="frame || undefined" tabindex="0" role="region" :aria-label="data.caption || 'ภาพชุด'">
      <ol>
        <li v-for="(c, i) in cells" :key="i" :class="c.kind === 'photo' ? 'set-item' : undefined">
          <div v-if="c.kind === 'slot'" class="slot"><span class="slot-label">ยังไม่ได้แปะรูป</span><span class="hand">{{ c.label }}</span></div>
          <PhotoCell v-else :photo="c.photo" :url="url" :srcset="srcset" :sizes="preset.sizes" :meta="lbMeta(c.photo)" />
        </li>
        <template v-for="k in copies" :key="`copy-${k}`">
          <li v-for="(c, i) in photos" :key="`dup-${k}-${i}`" class="set-item" data-dup aria-hidden="true" inert>
            <PhotoCell :photo="c.photo" :url="url" :srcset="srcset" :sizes="preset.sizes" :meta="lbMeta(c.photo)" />
          </li>
        </template>
      </ol>
    </div>
    <div v-else class="set-grid" @click.capture="swallow">
      <template v-for="(c, i) in cells" :key="i">
        <div v-if="c.kind === 'slot'" class="slot"><span class="slot-label">ยังไม่ได้แปะรูป</span><span class="hand">{{ c.label }}</span></div>
        <div
          v-else :class="['set-item', drag?.i === i && drag.lift && 'is-held']" :style="cellStyle(i, c.photo)"
          @pointerdown="grab($event, i)" @pointermove="pull" @pointerup="drop" @pointercancel="drag = null" @dragstart.prevent
        >
          <PhotoCell :photo="c.photo" :url="url" :srcset="srcset" :sizes="preset.sizes" :meta="lbMeta(c.photo)" />
          <span v-if="layout === 'two-column' && c.photo.caption" class="set-cap" v-html="sanitizeInline(c.photo.caption)" />
        </div>
      </template>
    </div>
    <template v-if="stack">
      <p class="stack-hint" aria-hidden="true"><span class="stack-hint-mouse">ลากรูปออกเพื่อสับ</span><span class="stack-hint-touch">ปัดรูปซ้าย–ขวาเพื่อสับ</span></p>
      <button type="button" class="stack-shuffle" @click="shuffle">สับรูป ↻</button>
    </template>
    <figcaption v-if="caption" class="hand" v-html="caption" />
  </figure>
</template>
