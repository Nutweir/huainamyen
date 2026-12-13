/* ปักตะกร้า: which products readers may see. A product needs a name and an https:// link. */
import type { ShopItem, ShopSettings } from "@/types/content";

export const SHOP_DEFAULTS = {
  title: "ปักตะกร้า",
  disclosure: "ลิงก์ในส่วนนี้เป็นลิงก์ Shopee Affiliate",
};

export const safeShopUrl = (url: string): string => {
  const u = (url || "").trim();
  if (!/^https:\/\/[^\s"'<>]+$/i.test(u)) return "";
  try { return new URL(u).protocol === "https:" ? u : ""; } catch { return ""; }
};

export const shopItems = (shop: ShopSettings | null | undefined): ShopItem[] =>
  (shop?.items || []).filter(i => i.name?.trim() && safeShopUrl(i.url));
