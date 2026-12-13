import { describe, expect, it } from "vitest";
import { safeShopUrl, shopItems } from "@/utils/shop";

describe("ปักตะกร้า links", () => {
  it("keeps https links only", () => {
    expect(safeShopUrl(" https://s.shopee.co.th/abc ")).toBe("https://s.shopee.co.th/abc");
    expect(safeShopUrl("http://shopee.co.th/x")).toBe("");
    expect(safeShopUrl("javascript:alert(1)")).toBe("");
    expect(safeShopUrl('https://x.com/"><script>')).toBe("");
    expect(safeShopUrl("")).toBe("");
  });
  it("shows only products with a name and a usable link", () => {
    const items = shopItems({ items: [{ name: "A", url: "https://s.shopee.co.th/a" }, { name: "", url: "https://s.shopee.co.th/b" }, { name: "C", url: "ftp://c" }] });
    expect(items.map(i => i.name)).toEqual(["A"]);
    expect(shopItems(null)).toEqual([]);
  });
});
