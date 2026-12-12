import { describe, expect, it } from "vitest";
import { parsePairs } from "@/utils/format";

describe("parsePairs", () => {
  it("splits each line at the first colon only", () => {
    expect(parsePairs("ออกเดินทาง: 05:30 น.\nเพซ: 22:41 นาที/กม.")).toEqual([["ออกเดินทาง", "05:30 น."], ["เพซ", "22:41 นาที/กม."]]);
  });
  it("trims, skips blank lines, and keeps a line with no colon as a heading with no value", () => {
    expect(parsePairs("  ค่าทริป :  3,000 บาท \n\nหมายเหตุ")).toEqual([["ค่าทริป", "3,000 บาท"], ["หมายเหตุ", ""]]);
  });
});
