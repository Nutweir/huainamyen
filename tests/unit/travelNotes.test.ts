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

describe("Travel Notes route drawing", () => {
  const route = { viewBox: "0 0 10 40", d: "M1 1L9 1L9 39Z", stats: [["12.63", "กม."], ["4:46:19", "เวลาเดิน"]] as [string, string][], note: "Garmin · ไป–กลับ" };

  it("draws the route and its numbers in the header", () => {
    const w = mount(TravelNotes, { props: { notes: notes({ route }) } });
    expect(w.find(".notes-head--route").exists()).toBe(true);
    expect(w.find(".route path").attributes("d")).toBe(route.d);
    expect(w.find(".route svg").attributes("aria-hidden")).toBe("true");
    expect(w.find(".route figcaption").text()).toContain("12.63 กม.");
    expect(w.find(".route figcaption").text()).toContain("Garmin · ไป–กลับ");
  });

  it("leaves out a route whose path is not plain numbers", () => {
    const w = mount(TravelNotes, { props: { notes: notes({ route: { ...route, d: "M1 1\"/><script>x</script>" } }) } });
    expect(w.find(".route").exists()).toBe(false);
    expect(w.find(".notes-head--route").exists()).toBe(false);
  });

  it("has no route figure when the trip has none", () => {
    expect(mount(TravelNotes, { props: { notes: notes() } }).find(".route").exists()).toBe(false);
  });
});
