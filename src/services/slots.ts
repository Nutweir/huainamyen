import { isPlaceholder, type Block, type BlockDataMap, type MediaAsset, type SetItem, type TripBundle, type TripDay } from "@/types/content";

/*
 * Empty photo slots: a spot in the story that says what picture belongs there ("เพิ่มภาพทุ่งหญ้าสีทอง").
 * The owner fills it later, usually from a phone, and it turns into a normal photo, photo set or clip
 * in the same place. Readers never see an empty slot (BlockView/PhotoSet skip them).
 */

/** What may go in a slot. Older slots have no `accept`: photos only. */
export const slotAccept = (d: BlockDataMap["placeholder"]) => d.accept || "image";

/** Photos and clips the owner actually picked (a clip's poster rides along with it, but is not a pick of its own). */
export const mainPicks = (assets: MediaAsset[]) => assets.filter(a => !assets.some(v => v.posterId === a.id));

/**
 * Turn a slot block into what was picked, in place (same id, same spot): a clip → video; several photos
 * → photo set (setLayout); one photo → photo in `layout`, or a set when the slot has a set layout only.
 * Returns false when nothing usable was picked.
 */
export function fillSlotBlock(block: Block, assets: MediaAsset[]): boolean {
  if (block.type !== "placeholder") return false;
  const d = block.data, picks = mainPicks(assets);
  const accept = slotAccept(d);
  const clip = accept !== "image" ? picks.find(a => a.kind === "video") : undefined;
  const photos = accept !== "video" ? picks.filter(a => a.kind === "image") : [];
  const target = block as unknown as { type: Block["type"]; data: unknown };
  if (clip && !photos.length) {
    target.type = "video";
    target.data = { mediaId: clip.id, caption: "", label: d.label } satisfies BlockDataMap["video"];
    return true;
  }
  if (!photos.length) return false;
  // several photos → a set (in the slot's set layout); one photo → the single layout, unless the slot is only a set
  if (photos.length > 1 || (d.setLayout && !d.layout)) {
    target.type = "images";
    target.data = { items: photos.map(a => ({ mediaId: a.id })), layout: d.setLayout || "", caption: "", position: d.position } satisfies BlockDataMap["images"];
    return true;
  }
  target.type = "image";
  target.data = {
    item: { mediaId: photos[0].id }, layout: d.layout, position: d.position, tone: "", reveal: "", besideCount: 3, text: [],
  } satisfies BlockDataMap["image"];
  return true;
}

/** Put picked photos into a set's waiting spot `index` (several photos take its place, in order). */
export function fillSetItem(items: SetItem[], index: number, assets: MediaAsset[]): number {
  const photos = mainPicks(assets).filter(a => a.kind === "image");
  if (photos.length) items.splice(index, 1, ...photos.map(a => ({ mediaId: a.id })));
  return photos.length;
}

/** Add photos to a set: the first waiting spot takes them, otherwise they go at the end. */
export function addToSet(items: SetItem[], assets: MediaAsset[]): number {
  const i = items.findIndex(isPlaceholder);
  if (i >= 0) return fillSetItem(items, i, assets);
  const photos = mainPicks(assets).filter(a => a.kind === "image");
  items.push(...photos.map(a => ({ mediaId: a.id })));
  return photos.length;
}

/** The note shown in an empty slot, or "" when the block is not waiting for a picture. */
export function slotHint(b: Block): string {
  if (b.type === "placeholder") return b.data.label || (slotAccept(b.data) === "video" ? "เพิ่มวิดีโอ" : "เพิ่มรูป");
  if (b.type === "images" && b.data.items.length && b.data.items.every(isPlaceholder)) {
    return b.data.items.map(i => (i as { placeholder: string }).placeholder).filter(Boolean).join(" · ") || "เพิ่มรูป";
  }
  return "";
}

/** How many spots in a day still wait for a picture. */
export const openSlots = (day: TripDay) => day.blocks.filter(b => slotHint(b)).length;

/** Trip-level spots (cover, closing photo) that are still empty, with what belongs there. */
export function tripSlots(bundle: TripBundle): { field: "cover" | "ending"; hint: string }[] {
  const out: { field: "cover" | "ending"; hint: string }[] = [];
  if (!bundle.trip.coverId) out.push({ field: "cover", hint: "รูปปก — ภาพที่ดีที่สุดของทริปนี้" });
  if (bundle.ending && !bundle.ending.photo) out.push({ field: "ending", hint: "รูปปิดท้าย — ภาพที่สื่อความหมายของทริปได้ดีที่สุด" });
  return out;
}
