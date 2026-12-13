<script setup lang="ts">
/*
 * ปักตะกร้า: one list of products shown at the end of every journey (stored in site settings).
 * Like the About page there is no draft: saving puts it on the site straight away.
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { onBeforeRouteLeave } from "vue-router";
import type { MediaAsset, ShopItem, ShopSettings } from "@/types/content";
import { useBackend } from "@/services";
import { useToast } from "@/composables/useToast";
import { clone } from "@/utils/format";
import { SHOP_DEFAULTS, safeShopUrl } from "@/utils/shop";
import MediaPicker from "@/components/admin/MediaPicker.vue";

const { repo } = useBackend();
const { toast } = useToast();
type Row = ShopItem & { key: number };
let keys = 0;
const loaded = ref(false);
const title = ref("");
const intro = ref("");
const disclosure = ref("");
const rows = ref<Row[]>([]);
const saved = ref("");
const saving = ref(false);
const picker = ref<InstanceType<typeof MediaPicker> | null>(null);
let picking = -1;

const draft = computed<ShopSettings>(() => ({
  title: title.value.trim(), intro: intro.value.trim(), disclosure: disclosure.value.trim(),
  items: rows.value.map(({ key: _k, ...it }) => ({ name: it.name.trim(), url: it.url.trim(), price: it.price?.trim() || "", note: it.note?.trim() || "", image: it.image || null })),
}));
const dirty = computed(() => loaded.value && JSON.stringify(draft.value) !== saved.value);
const badUrl = (r: Row) => !!r.url.trim() && !safeShopUrl(r.url);

onMounted(async () => {
  try {
    const s = (await repo.getSite()).shop;
    title.value = s?.title || ""; intro.value = s?.intro || ""; disclosure.value = s?.disclosure || "";
    rows.value = (s?.items || []).map(it => ({ ...clone(it), price: it.price || "", note: it.note || "", image: it.image || null, key: keys++ }));
    saved.value = JSON.stringify(draft.value);
    loaded.value = true;
  } catch (e) { toast((e as Error).message, true); }
});

const add = () => rows.value.push({ key: keys++, name: "", url: "", price: "", note: "", image: null });
const move = (i: number, d: number) => { const r = rows.value, j = i + d; if (j >= 0 && j < r.length) [r[i], r[j]] = [r[j], r[i]]; };
function pickFor(i: number) { picking = i; picker.value?.open(); }
function picked(assets: MediaAsset[]) {
  const a = assets.find(x => x.kind === "image");
  if (a && rows.value[picking]) rows.value[picking].image = { ...a, originalPath: null };
}

async function save() {
  const bad = rows.value.find(badUrl);
  if (bad) { toast(`ลิงก์ของ “${bad.name || "สินค้า"}” ต้องขึ้นต้นด้วย https://`, true); return; }
  const half = rows.value.find(r => !!r.name.trim() !== !!r.url.trim());
  if (half) { toast(`“${half.name || half.url}” ต้องมีทั้งชื่อและลิงก์`, true); return; }
  saving.value = true;
  try {
    // read the latest settings first so the site name and About page are kept as they are
    const site = await repo.getSite();
    await repo.saveSite({ ...site, shop: clone(draft.value) });
    saved.value = JSON.stringify(draft.value);
    toast("บันทึกแล้ว — แสดงท้ายทุกทริปแล้ว");
  } catch (e) { toast((e as Error).message, true); }
  finally { saving.value = false; }
}
const beforeUnload = (e: BeforeUnloadEvent) => { if (dirty.value) { e.preventDefault(); e.returnValue = ""; } };
onMounted(() => addEventListener("beforeunload", beforeUnload));
onBeforeUnmount(() => removeEventListener("beforeunload", beforeUnload));
onBeforeRouteLeave(() => !dirty.value || confirm("ยังไม่ได้บันทึกปักตะกร้า ออกเลยไหม?"));
</script>

<template>
  <main class="mx-auto grid max-w-3xl gap-4 px-4 py-6">
    <div class="flex flex-wrap items-center gap-3">
      <h1 class="font-display text-2xl">ปักตะกร้า</h1>
      <span class="text-sm" :class="dirty ? 'text-earth' : 'text-muted'" role="status">{{ dirty ? "ยังไม่บันทึก" : loaded ? "บันทึกแล้ว" : "" }}</span>
      <button class="btn ml-auto" :disabled="!dirty || saving" @click="save">{{ saving ? "กำลังบันทึก…" : "บันทึก (ขึ้นเว็บทันที)" }}</button>
    </div>
    <p class="text-sm text-muted">รายการเดียวกันแสดงท้ายทุกทริป และมีแท็บ “ปักตะกร้า” บนแถบด้านบน · ถ้ายังไม่มีสินค้า แท็บจะไม่แสดง</p>
    <p v-if="!loaded" class="text-muted">กำลังโหลด…</p>
    <template v-else>
      <section class="card grid gap-3 p-4" aria-labelledby="sh-head">
        <h2 id="sh-head" class="font-display text-lg">หัวข้อ</h2>
        <label class="field"><span>ชื่อส่วน (ว่าง = “{{ SHOP_DEFAULTS.title }}”)</span><input v-model="title" class="input" maxlength="60"></label>
        <label class="field"><span>คำนำสั้น ๆ (ไม่ใส่ก็ได้)</span><input v-model="intro" class="input" maxlength="200" placeholder="เช่น ของที่ใช้จริงในทริปนี้"></label>
        <label class="field"><span>หมายเหตุท้ายรายการ (ว่าง = “{{ SHOP_DEFAULTS.disclosure }}”)</span><input v-model="disclosure" class="input" maxlength="200"></label>
      </section>

      <section class="card grid gap-3 p-4" aria-labelledby="sh-items">
        <h2 id="sh-items" class="font-display text-lg">สินค้า ({{ rows.length }})</h2>
        <div v-for="(r, i) in rows" :key="r.key" class="grid gap-2 rounded-lg border border-rule p-3" data-shop-item>
          <div class="flex items-center gap-1 text-xs text-muted">
            <span>ชิ้นที่ {{ i + 1 }}</span>
            <button type="button" class="ml-auto rounded px-1.5 hover:bg-[#eee8dc] disabled:opacity-30" :disabled="i === 0" :aria-label="`เลื่อนชิ้นที่ ${i + 1} ขึ้น`" @click="move(i, -1)">↑</button>
            <button type="button" class="rounded px-1.5 hover:bg-[#eee8dc] disabled:opacity-30" :disabled="i === rows.length - 1" :aria-label="`เลื่อนชิ้นที่ ${i + 1} ลง`" @click="move(i, 1)">↓</button>
            <button type="button" class="rounded px-1.5 text-danger hover:bg-[#fbeee9]" :aria-label="`ลบชิ้นที่ ${i + 1}`" @click="rows.splice(i, 1)">✕</button>
          </div>
          <div class="flex gap-3">
            <button type="button" class="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded border border-rule bg-[#efe9dd] text-xs text-muted" :aria-label="r.image ? `เปลี่ยนรูปของชิ้นที่ ${i + 1}` : `เลือกรูปของชิ้นที่ ${i + 1}`" @click="pickFor(i)">
              <img v-if="r.image" :src="repo.mediaUrl(r.image, 300)" alt="" class="h-full w-full object-cover">
              <span v-else>+ รูป</span>
            </button>
            <div class="grid flex-1 gap-2">
              <label class="field"><span>ชื่อสินค้า</span><input v-model="r.name" class="input" maxlength="120"></label>
              <label class="field"><span>ลิงก์ Shopee</span><input v-model="r.url" class="input" inputmode="url" placeholder="https://s.shopee.co.th/…" :aria-invalid="badUrl(r)" :class="badUrl(r) ? 'border-danger' : ''"></label>
              <p v-if="badUrl(r)" class="text-xs text-danger" role="alert">ลิงก์ต้องขึ้นต้นด้วย https://</p>
            </div>
          </div>
          <div class="grid gap-2 sm:grid-cols-[10rem_1fr]">
            <label class="field"><span>ราคา (ไม่ใส่ก็ได้)</span><input v-model="r.price" class="input" maxlength="30" placeholder="฿590"></label>
            <label class="field"><span>บรรทัดสั้น ๆ (ไม่ใส่ก็ได้)</span><input v-model="r.note" class="input" maxlength="140" placeholder="เช่น ใช้ตอนรอพระอาทิตย์ขึ้น"></label>
          </div>
          <button v-if="r.image" type="button" class="w-fit text-xs underline" @click="r.image = null">เอารูปออก</button>
        </div>
        <button type="button" class="btn btn-ghost w-fit" @click="add">+ เพิ่มสินค้า</button>
      </section>
    </template>
    <MediaPicker ref="picker" layout="gallery" @pick="picked" />
  </main>
</template>
