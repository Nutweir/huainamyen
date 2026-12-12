import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import TravelNotes from "@/components/diary/TravelNotes.vue";
import type { TravelNotes as Notes } from "@/types/content";

const notes = (o: Partial<Notes> = {}): Notes => ({
  lede: "", disclaimer: "", facts: [], places: [], mapNote: "", expensesBefore: "", expenses: [], split: [], splitNote: "", contacts: [], aliases: {},
  sections: [{ anchor: "note-1", title: "การเดินทาง", en: "", kind: "html", html: "<p>ไปรถตู้</p>" }],
  ...o,
});
const place = { key: "p1", name: "บ้านมูเซอปากทาง", area: "อมก๋อย", coordinates: "17.5689945, 98.5238601", embed: "" };

describe("Travel Notes map", () => {
  it("shows the places' map even when no section is set to the map", () => {
    const w = mount(TravelNotes, { props: { notes: notes({ places: [place] }) } });
    const frame = w.find("iframe");
    expect(frame.exists()).toBe(true);
    expect(frame.attributes("src")).toContain("q=17.5689945,98.5238601");
    expect(w.find("#map h3").text()).toContain("แผนที่");
  });

  it("does not add a second map when a section already shows it", () => {
    const sections: Notes["sections"] = [{ anchor: "where", title: "ที่ตั้ง", en: "", kind: "map", html: "" }];
    const w = mount(TravelNotes, { props: { notes: notes({ places: [place], sections }) } });
    expect(w.findAll("iframe")).toHaveLength(1);
    expect(w.find("#map").exists()).toBe(false);
  });

  it("adds nothing when there are no places", () => {
    const w = mount(TravelNotes, { props: { notes: notes() } });
    expect(w.findAll(".note-sec")).toHaveLength(1);
  });
});
