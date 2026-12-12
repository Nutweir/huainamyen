import { describe, expect, it } from "vitest";
import { coordsOf, mapEmbedOf, safeHref, safeMapEmbed, sanitizeInline, sanitizeNotes } from "@/utils/sanitize";

describe("sanitizeInline (story text)", () => {
  it("keeps emphasis, line breaks and safe links", () => {
    expect(sanitizeInline('<b>หนา</b> <i>เอียง</i><br><a href="https://example.com">ลิงก์</a>'))
      .toBe('<b>หนา</b> <i>เอียง</i><br><a href="https://example.com" target="_blank" rel="noopener noreferrer">ลิงก์</a>');
  });
  it("removes scripts, event handlers and javascript: links", () => {
    const out = sanitizeInline('<img src=x onerror="alert(1)"><script>alert(1)</script><a href="javascript:alert(1)">x</a><b onclick="x()">ok</b>');
    expect(out).not.toMatch(/script|onerror|onclick|javascript:|<img/i);
    expect(out).toContain("<b>ok</b>");
  });
  it("drops block tags but keeps their Thai text", () => {
    expect(sanitizeInline("<div><h1>หัวข้อ</h1></div>")).toBe("หัวข้อ");
  });
});

describe("sanitizeNotes (travel notes)", () => {
  it("allows lists and the tip aside, strips unknown classes, styles and frames", () => {
    const out = sanitizeNotes('<ul><li class="tip evil" style="color:red">ข้อ</li></ul><aside class="tip">t</aside><iframe src="x"></iframe>');
    expect(out).toBe('<ul><li class="tip">ข้อ</li></ul><aside class="tip">t</aside>');
  });
});

describe("paragraph styles (About page)", () => {
  it("keeps alignment, size and handwriting classes, drops anything else", () => {
    expect(sanitizeNotes('<p class="al-center sz-xl f-hand evil" style="color:red" onclick="x()">กลอน</p>')).toBe('<p class="al-center sz-xl f-hand">กลอน</p>');
  });
});

describe("URL guards", () => {
  it("contacts accept web, phone and e-mail only", () => {
    expect(safeHref("tel:0803852146")).toBe("tel:0803852146");
    expect(safeHref("https://huainamyen.netlify.app/")).toBe("https://huainamyen.netlify.app/");
    expect(safeHref("javascript:alert(1)")).toBe("");
    expect(safeHref("data:text/html,x")).toBe("");
  });
  it("map frames accept Google Maps embeds only", () => {
    expect(safeMapEmbed("https://www.google.com/maps/embed?pb=!1m18")).toBe("https://www.google.com/maps/embed?pb=!1m18");
    expect(safeMapEmbed("https://evil.example/maps/embed?x")).toBe("");
    expect(safeMapEmbed("javascript:alert(1)")).toBe("");
  });
});

describe("maps from what people paste", () => {
  const pb = "https://www.google.com/maps/embed?pb=!1m18!1m12";
  it("takes the src out of Google's <iframe> code", () => {
    expect(mapEmbedOf({ embed: `<iframe src="${pb}&amp;x=1" width="600" height="450"></iframe>`, coordinates: "" })).toBe(`${pb}&x=1`);
  });
  it("falls back to the coordinates, from the field or a pasted Maps link", () => {
    expect(mapEmbedOf({ embed: "", coordinates: "18.3591, 98.4726" })).toBe("https://www.google.com/maps?q=18.3591,98.4726&z=14&output=embed");
    expect(mapEmbedOf({ embed: "https://www.google.com/maps/place/x/@18.3591,98.4726,15z", coordinates: "" })).toContain("q=18.3591,98.4726");
    expect(safeMapEmbed(mapEmbedOf({ embed: "", coordinates: "18.3591, 98.4726" }))).not.toBe("");
  });
  it("nothing usable → no frame", () => {
    expect(mapEmbedOf({ embed: "https://maps.app.goo.gl/abc", coordinates: "" })).toBe("");
    expect(mapEmbedOf({ embed: '<iframe src="https://evil.example/x"></iframe>', coordinates: "" })).toBe("");
    expect(coordsOf("123.4, 98.1")).toBeNull();
  });
});

describe("notesText", () => {
  it("turns plain text into paragraphs and a list", async () => {
    const { notesText } = await import("@/utils/sanitize");
    const html = notesText("ควรเตรียม\n\n- เต็นท์\n- ถุงนอน <0°C>\n\nสำหรับผม\nบรรทัดสอง");
    expect(html).toBe("<p>ควรเตรียม</p><ul><li>เต็นท์</li><li>ถุงนอน &lt;0°C&gt;</li></ul><p>สำหรับผม<br>บรรทัดสอง</p>");
  });
  it("splits a list that follows a line with no blank line", async () => {
    const { notesText } = await import("@/utils/sanitize");
    expect(notesText("ของที่ต้องมี:\n- ไฟฉาย")).toBe("<p>ของที่ต้องมี:</p><ul><li>ไฟฉาย</li></ul>");
  });
  it("leaves text that is already HTML alone", async () => {
    const { notesText } = await import("@/utils/sanitize");
    expect(notesText("<p>a</p>\n- b")).toBe("<p>a</p>\n- b");
  });
});
