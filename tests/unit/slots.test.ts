import { describe, expect, it } from "vitest";
import type { Block, MediaAsset, SetItem } from "@/types/content";
import { newBlock } from "@/services/factory";
import { addToSet, fillSetItem, fillSlotBlock, openSlots, slotHint } from "@/services/slots";

const asset = (id: string, kind: "image" | "video" = "image", posterId: string | null = null) => ({ id, kind, posterId } as MediaAsset);

describe("fillSlotBlock", () => {
  it("one photo becomes a photo with the slot's layout, in the same block", () => {
    const b = newBlock("placeholder", { label: "เพิ่มภาพทุ่งหญ้าสีทอง", layout: "full", position: "" }) as Block;
    const id = b.id;
    expect(fillSlotBlock(b, [asset("a")])).toBe(true);
    expect(b.id).toBe(id);
    expect(b.type).toBe("image");
    if (b.type === "image") { expect(b.data.item.mediaId).toBe("a"); expect(b.data.layout).toBe("full"); }
  });
  it("several photos become a set; a set layout keeps even one photo a set", () => {
    const many = newBlock("placeholder", { label: "x", layout: "wide" }) as Block;
    fillSlotBlock(many, [asset("a"), asset("b")]);
    expect(many.type).toBe("images");
    const one = newBlock("placeholder", { label: "x", layout: "", setLayout: "collage" }) as Block;
    fillSlotBlock(one, [asset("a")]);
    expect(one.type).toBe("images");
    if (one.type === "images") expect(one.data.layout).toBe("collage");
    const either = newBlock("placeholder", { label: "x", layout: "full", setLayout: "gallery" }) as Block;
    fillSlotBlock(either, [asset("a")]);
    expect(either.type).toBe("image");
  });
  it("a clip becomes a video when the slot takes clips; its poster is not a pick", () => {
    const b = newBlock("placeholder", { label: "เพิ่มวิดีโอ", accept: "any" }) as Block;
    expect(fillSlotBlock(b, [asset("v", "video", "p"), asset("p")])).toBe(true);
    expect(b.type).toBe("video");
    if (b.type === "video") expect(b.data.mediaId).toBe("v");
  });
  it("refuses what the slot does not take", () => {
    const photosOnly = newBlock("placeholder", { label: "x" }) as Block;
    expect(fillSlotBlock(photosOnly, [asset("v", "video")])).toBe(false);
    expect(photosOnly.type).toBe("placeholder");
  });
});

describe("sets", () => {
  it("picked photos take the waiting spot's place, in order", () => {
    const items: SetItem[] = [{ mediaId: "x" }, { placeholder: "เพิ่มภาพชาบู" }];
    addToSet(items, [asset("a"), asset("b")]);
    expect(items).toEqual([{ mediaId: "x" }, { mediaId: "a" }, { mediaId: "b" }]);
    addToSet(items, [asset("c")]);
    expect(items.at(-1)).toEqual({ mediaId: "c" });
    fillSetItem(items, 0, [asset("d")]);
    expect(items[0]).toEqual({ mediaId: "d" });
  });
});

describe("hints", () => {
  it("only waiting spots have a hint, and a day counts them", () => {
    const blocks = [
      newBlock("paragraph", { html: "ข้อความ" }),
      newBlock("placeholder", { label: "เพิ่มภาพกาแฟ" }),
      newBlock("images", { items: [{ placeholder: "เพิ่มภาพเต็นท์" }] }),
      newBlock("images", { items: [{ mediaId: "a" }, { placeholder: "อีกรูป" }] }),
    ] as Block[];
    expect(blocks.map(slotHint)).toEqual(["", "เพิ่มภาพกาแฟ", "เพิ่มภาพเต็นท์", ""]);
    expect(openSlots({ id: "d", dayNumber: 1, date: null, route: [], mood: "day", closing: "", blocks })).toBe(2);
  });
});
