import { expect, test, type Page } from "@playwright/test";

/* Local test mode only: the login below is the documented local test login, not a real account. */
async function signIn(page: Page) {
  await page.goto("admin");
  await expect(page).toHaveURL(/admin\/login/);
  await page.getByLabel("อีเมล").fill("owner@local");
  await page.getByLabel("รหัสผ่าน").fill("local");
  await page.getByRole("button", { name: "เข้าสู่ระบบ", exact: true }).click();
  await expect(page.getByRole("heading", { name: "ภาพรวม" })).toBeVisible();
}

/** Trips are cards; the card itself opens the editor. */
async function openTrip(page: Page, title: string) {
  await page.locator("main ul > li.group").filter({ hasText: title }).getByRole("link").first().click();
  await expect(page).toHaveURL(/admin\/trips\/[0-9a-f-]+/);
}

test("admin pages need a sign-in", async ({ page }) => {
  await page.goto("admin/trips");
  await expect(page).toHaveURL(/admin\/login\?next=/);
});

test("write a new trip: draft stays private until published, then readers see it", async ({ page, context }) => {
  page.on("dialog", d => d.accept());
  await signIn(page);

  // create
  await page.getByRole("button", { name: "+ เริ่มทริปใหม่" }).click();
  await page.getByLabel("ชื่อทริป").fill("ทดสอบ E2E");
  await page.getByLabel("ลิงก์ (slug)").fill("e2e-trip");
  await page.getByLabel("วันไป").fill("2027-02-01");
  await page.getByRole("button", { name: "สร้างแล้วเริ่มเขียน" }).click();
  await expect(page).toHaveURL(/admin\/trips\/[0-9a-f-]+$/);

  // write a paragraph; autosave
  await page.getByRole("button", { name: /\+ เพิ่มเนื้อหา/ }).click();
  await page.getByRole("button", { name: "ย่อหน้า", exact: true }).click();
  const editor = page.locator(".ProseMirror");
  await editor.click();
  await editor.pressSequentially("ข้อความลับก่อนเผยแพร่");

  // the live preview beside the editor shows it as readers will see it, outlined, before any save
  const preview = page.frameLocator('iframe[title="ตัวอย่างหน้าบันทึก"]');
  const shown = preview.locator("[data-block]").filter({ hasText: "ข้อความลับก่อนเผยแพร่" });
  await expect(shown).toBeVisible();
  await expect(shown).toHaveCSS("outline-style", "dashed");

  await expect(page.getByRole("status").filter({ hasText: "บันทึกแล้ว" })).toBeVisible({ timeout: 10_000 });

  // readers can't see the draft
  const reader = await context.newPage();
  await reader.goto("journeys/e2e-trip");
  await expect(reader.getByText("ไม่พบบันทึกนี้")).toBeVisible();

  // preview shows it
  await reader.goto(page.url() + "/preview");
  await expect(reader.getByText("ข้อความลับก่อนเผยแพร่")).toBeVisible();

  // publish → readers see it
  await page.getByRole("button", { name: "เผยแพร่", exact: true }).click();
  // the check runs first; a new trip has no cover yet, which is a warning, not a blocker
  const check = page.locator("dialog[open]");
  await expect(check).toContainText("ยังไม่มีรูปปก");
  await check.getByRole("button", { name: /^เผยแพร่/ }).click();
  await expect(page.getByText("เผยแพร่แล้ว").first()).toBeVisible();
  await reader.goto("journeys/e2e-trip");
  await expect(reader.getByText("ข้อความลับก่อนเผยแพร่")).toBeVisible();

  // unpublish → hidden again
  await page.getByRole("button", { name: "ยกเลิกเผยแพร่" }).click();
  await expect(page.locator(".chip").filter({ hasText: "ฉบับร่าง" })).toBeVisible();
  await reader.goto("journeys/e2e-trip");
  await expect(reader.getByText("ไม่พบบันทึกนี้")).toBeVisible();
});

test("rich text cannot inject markup", async ({ page }) => {
  page.on("dialog", d => d.accept());
  await signIn(page);
  await page.goto("admin/trips");
  await openTrip(page, "Huai Nam Yen");
  await page.getByRole("button", { name: /\+ เพิ่มเนื้อหา/ }).click();
  await page.getByRole("button", { name: "ย่อหน้า", exact: true }).click();
  const editor = page.locator(".ProseMirror");
  await editor.click();
  await editor.pressSequentially('<img src=x onerror="window.__xss=1">');
  await expect(page.getByRole("status").filter({ hasText: "บันทึกแล้ว" })).toBeVisible({ timeout: 10_000 });
  await page.goto(page.url() + "/preview");
  await expect(page.getByText('<img src=x onerror="window.__xss=1">')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
});

test("add a photo right where you are writing, and see it in the preview", async ({ page }) => {
  await signIn(page);
  await page.goto("admin/trips");
  await openTrip(page, "Huai Nam Yen");
  await page.locator('section[aria-label="เนื้อหาของวัน"] li button[aria-pressed]').filter({ hasText: "ถ้าดูจากเวลาแล้ว" }).click();
  await page.getByRole("button", { name: /\+ รูปเล็กข้างข้อความ/ }).click();
  const picker = page.locator("dialog[open]");
  await picker.locator("ul button[aria-pressed]").first().click();
  await picker.getByRole("button", { name: "ใช้ที่เลือก" }).click();
  // the print sits beside that paragraph in the live preview, outlined as the current block
  const beside = page.frameLocator('iframe[title="ตัวอย่างหน้าบันทึก"]').locator(".beside").filter({ hasText: "ถ้าดูจากเวลาแล้ว" });
  await expect(beside).toBeVisible();
  await expect(beside.locator("[data-block]").first()).toHaveCSS("outline-style", "dashed");
});

test("drag blocks with the mouse to reorder them, or onto another day", async ({ page }) => {
  await signIn(page);
  await page.goto("admin/trips");
  await openTrip(page, "Huai Nam Yen");
  const rows = page.locator("[data-row]");
  await expect(rows.nth(3)).toContainText("ถ้าดูจากเวลาแล้ว");
  const from = (await rows.nth(3).boundingBox())!, to = (await rows.nth(1).boundingBox())!;
  await page.mouse.move(from.x + 80, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 80, to.y + 4, { steps: 8 });
  await expect(page.locator("ol .bg-forest.h-1")).toBeVisible(); // the drop line
  await page.mouse.up();
  await expect(rows.nth(1)).toContainText("ถ้าดูจากเวลาแล้ว");
  await expect(rows.nth(2)).toContainText("เช้าวันนั้น");

  // onto the Day 02 button: moves to the end of that day
  const day2 = page.locator('[data-day-drop="1"]');
  const before = Number((await day2.innerText()).match(/(\d+) ส่วน/)![1]);
  const src = (await rows.nth(1).boundingBox())!, target = (await day2.boundingBox())!;
  await page.mouse.move(src.x + 80, src.y + src.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + 20, target.y + target.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(day2).toContainText(`${before + 1} ส่วน`);
  await expect(page.locator("[data-row]").last()).toContainText("ถ้าดูจากเวลาแล้ว");
});

test("click in the live preview to edit that spot; undo with Ctrl+Z", async ({ page }) => {
  page.on("dialog", d => d.accept());
  await signIn(page);
  await page.goto("admin/trips");
  await openTrip(page, "Huai Nam Yen");
  const preview = page.frameLocator('iframe[title="ตัวอย่างหน้าบันทึก"]');
  await preview.locator("[data-block]").filter({ hasText: "ระหว่างทางบรรยากาศดี" }).first().click();
  await expect(page.locator('[data-row] button[aria-pressed="true"]')).toContainText("ระหว่างทางบรรยากาศดี");

  const rows = page.locator("[data-row]");
  const third = await rows.nth(2).innerText();
  await rows.nth(2).getByRole("button", { name: /^ลบ/ }).click();
  await expect.poll(() => rows.nth(2).innerText()).not.toBe(third);
  await page.locator("body").click({ position: { x: 5, y: 300 } });
  await page.keyboard.press("Control+z");
  await expect.poll(() => rows.nth(2).innerText()).toBe(third);
  await page.keyboard.press("Control+y");
  await expect.poll(() => rows.nth(2).innerText()).not.toBe(third);
  await page.getByRole("button", { name: "ย้อนกลับ" }).click();
  await expect.poll(() => rows.nth(2).innerText()).toBe(third);
});

test("publishing is held back while something is broken, and the list takes you there", async ({ page }) => {
  await signIn(page);
  await page.goto("admin/trips");
  await openTrip(page, "Huai Nam Yen");
  await page.getByRole("button", { name: /\+ เพิ่มเนื้อหา/ }).click();
  await page.getByRole("button", { name: "รูป", exact: true }).click();
  await page.getByRole("button", { name: "เผยแพร่ฉบับนี้" }).click();
  const check = page.locator("dialog[open]");
  await expect(check).toContainText("ต้องแก้ก่อนเผยแพร่");
  await expect(check.getByRole("button", { name: /^เผยแพร่/ })).toBeDisabled();
  await check.getByRole("button", { name: /ยังไม่ได้เลือกรูป/ }).click();
  await expect(check).toBeHidden();
  await expect(page.locator('[data-row] button[aria-pressed="true"]')).toContainText("ยังไม่เลือกรูป");
});

test("drop a photo file from the computer between two paragraphs", async ({ page }) => {
  await signIn(page);
  await page.goto("admin/trips");
  await openTrip(page, "Huai Nam Yen");
  const rows = page.locator("[data-row]");
  await expect(rows.nth(3)).toBeVisible();
  const [above, below] = [await rows.nth(2).innerText(), await rows.nth(3).innerText()];
  // a real image file, dropped just above the 4th row
  await rows.nth(3).evaluate(async el => {
    const blob = await (await fetch("/huainamyen/trips/huai-nam-yen/day-02/waterfall.jpg")).blob();
    const dt = new DataTransfer();
    dt.items.add(new File([blob], "from-computer.jpg", { type: "image/jpeg" }));
    el.scrollIntoView({ block: "center" });
    const r = el.getBoundingClientRect();
    for (const type of ["dragenter", "dragover", "drop"]) el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, clientX: r.left + 80, clientY: r.top + 3, dataTransfer: dt }));
  });
  await expect(page.locator(".fixed.bottom-4")).toContainText("เพิ่ม 1 ไฟล์แล้ว", { timeout: 15_000 });
  await expect.poll(() => rows.nth(2).innerText()).toBe(above);
  await expect(rows.nth(3)).toContainText("รูป");
  await expect.poll(() => rows.nth(4).innerText()).toBe(below);
});

test("trip details tab: the preview sits beside the form and shows the share card", async ({ page }) => {
  await signIn(page);
  await page.goto("admin/trips");
  await openTrip(page, "Huai Nam Yen");
  await page.getByRole("tab", { name: /ข้อมูลทริป/ }).click();
  const frame = page.locator('iframe[title="ตัวอย่างหน้าบันทึก"]');
  await expect(frame).toBeVisible();
  await expect(page.locator(".fixed").filter({ has: frame })).toHaveCount(0); // docked, not a floating panel
  await expect(page.getByLabel("ตัวอย่างการ์ดตอนแชร์")).toContainText("Huai Nam Yen");
  await page.locator('[data-preview="#ending"] input').first().click();
  await expect(page.frameLocator('iframe[title="ตัวอย่างหน้าบันทึก"]').locator("#ending")).toBeInViewport();
});

test("see what changed since publishing, and the library says where a photo is used", async ({ page }) => {
  page.on("dialog", d => d.accept());
  await signIn(page);
  await page.goto("admin/trips");
  await openTrip(page, "Huai Nam Yen");
  await page.locator("[data-row]").nth(2).getByRole("button", { name: /^ลบ/ }).click();
  await page.getByRole("button", { name: "เทียบกับที่เผยแพร่" }).click();
  await expect(page.locator("dialog[open]")).toContainText("ลบย่อหน้า");
  // put it back from the list: the paragraph returns to its place and nothing is left to compare
  const rows = await page.locator("[data-row]").count();
  await page.locator("dialog[open]").getByRole("button", { name: /^ย้อนกลับ: ลบย่อหน้า/ }).click();
  await expect(page.locator("dialog[open]")).toContainText("ไม่มีอะไรเปลี่ยน");
  await expect(page.locator("[data-row]")).toHaveCount(rows + 1);
  await page.locator("dialog[open]").getByRole("button", { name: "ปิด" }).click();
  await page.locator("[data-row]").nth(2).getByRole("button", { name: /^ลบ/ }).click();

  await page.goto("admin/media");
  await page.locator("main ul li button").filter({ has: page.locator('img[alt*="น้องแพะ"]') }).first().click();
  const used = page.locator("aside").getByRole("link", { name: /Huai Nam Yen · Day 02/ });
  await expect(used).toBeVisible();
  await used.click();
  const row = page.locator('[data-row] button[aria-pressed="true"]');
  await expect(row).toContainText("ชุดรูป");
  await expect(row).toBeInViewport();
});

test("clicking the cover photo, title or a travel note in the preview takes you to that field", async ({ page }) => {
  await signIn(page);
  await page.goto("admin/trips");
  await openTrip(page, "Huai Nam Yen");
  await page.getByRole("tab", { name: /ข้อมูลทริป/ }).click();
  const preview = page.frameLocator('iframe[title="ตัวอย่างหน้าบันทึก"]');

  await preview.locator(".cover-photo img").click();
  const cover = page.locator('[data-field="cover"]');
  await expect(cover).toHaveClass(/field-flash/);
  await expect(cover).toBeInViewport();

  await preview.locator(".cover-meta").click();
  await expect(page.locator('[data-field="coverMeta"] textarea')).toBeFocused();

  await preview.locator("#notes .note-sec").first().click();
  await expect(page.getByRole("tab", { name: "ข้อมูลการเดินทาง" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator('details[data-field^="notes:"][open]').first()).toBeInViewport();
});

test("write the About page: text, links and photo show in the preview and on the site", async ({ page }) => {
  await signIn(page);
  await page.getByRole("navigation", { name: "เมนูหลังบ้าน" }).getByRole("link", { name: "เกี่ยวกับผู้เขียน" }).click();
  await page.locator(".ProseMirror").first().click();
  await page.keyboard.type("สวัสดีครับ ผมชอบเดินทาง");
  // this paragraph: centred, extra large, handwriting
  const style = page.getByRole("group", { name: "รูปแบบย่อหน้าที่ 1" });
  await style.getByRole("button", { name: "กึ่งกลาง" }).click();
  await style.getByRole("button", { name: "ใหญ่พิเศษ" }).click();
  await style.getByRole("button", { name: "ลายมือ" }).click();
  // links: pick a platform, type the username; a bad one is flagged, not silently dropped
  const add = page.getByRole("group", { name: "เพิ่มลิงก์" });
  await add.getByRole("button", { name: "Instagram" }).click();
  await page.keyboard.type("@example");
  await expect(page.getByText("https://www.instagram.com/example")).toBeVisible();
  await add.getByRole("button", { name: "อีเมล" }).click();
  await page.keyboard.type("not-an-email");
  await expect(page.getByRole("alert").filter({ hasText: "อีเมลไม่ถูกต้อง" })).toBeVisible();
  await page.getByRole("button", { name: "ลบลิงก์ อีเมล" }).click();
  await page.getByRole("button", { name: "เลือกรูป" }).click();
  const picker = page.locator("dialog[open]");
  await picker.locator("ul button[aria-pressed]").first().click();
  await picker.getByRole("button", { name: "ใช้ที่เลือก" }).click();

  const preview = page.frameLocator('iframe[title="ตัวอย่างหน้าเกี่ยวกับผู้เขียน"]');
  await expect(preview.locator(".about-story")).toContainText("สวัสดีครับ ผมชอบเดินทาง");
  await expect(preview.locator(".about-links a")).toContainText("Instagram");
  await expect(preview.locator(".about-links a svg")).toHaveCSS("color", "rgb(225, 48, 108)");
  await expect(preview.locator(".about-photo img")).toBeVisible();

  await page.getByRole("button", { name: "บันทึก (ขึ้นเว็บทันที)" }).click();
  await expect(page.locator("main [role=status]")).toHaveText("บันทึกแล้ว");
  await page.goto("about");
  await expect(page.locator(".about-story")).toContainText("สวัสดีครับ ผมชอบเดินทาง");
  await expect(page.locator(".about-links a")).toHaveAttribute("href", "https://www.instagram.com/example");
  const para = page.locator(".about-story p").first();
  await expect(para).toHaveClass("al-center sz-xl f-hand");
  await expect(para).toHaveCSS("text-align", "center");
});

test("start a trip from a shape: Thai title gets a link, days and moments are laid out, the card shows live", async ({ page }) => {
  await signIn(page);
  await page.goto("admin/trips");
  await page.getByRole("button", { name: /เริ่มทริปใหม่/ }).first().click();
  const dlg = page.locator("dialog[open]");
  await dlg.locator("label").filter({ hasText: "2 วัน 1 คืน" }).click();
  await dlg.getByLabel("ชื่อทริป").fill("ดอยหลวงเชียงดาว");
  await dlg.getByLabel("วันไป").fill("2027-02-27");
  await expect(dlg.getByLabel("ลิงก์ (slug)")).toHaveValue("trip-2027-02-27");
  await expect(dlg.getByLabel(/วันกลับ/)).toHaveValue("2027-02-28");
  await expect(dlg.getByLabel("ตัวอย่างการ์ดทริป")).toContainText("ดอยหลวงเชียงดาว");
  await dlg.getByRole("button", { name: "สร้างแล้วเริ่มเขียน" }).click();
  await expect(page.locator('[data-day-drop="1"]')).toContainText("2027-02-28");
  await expect(page.locator("[data-row]")).toHaveCount(4);
  await page.goto("admin/trips");
  await expect(page.locator("main ul > li.group").filter({ hasText: "ดอยหลวงเชียงดาว" })).toContainText("ฉบับร่าง");
});

test("swapping days asks first, and days out of date order can be put back with one click", async ({ page }) => {
  await signIn(page);
  await page.goto("admin/trips");
  await openTrip(page, "Huai Nam Yen");
  await page.locator('[data-day-drop="1"]').click();
  let asked = "";
  page.once("dialog", d => { asked = d.message(); void d.accept(); });
  await page.getByRole("button", { name: /สลับกับวันก่อน/ }).click();
  expect(asked).toContain("สลับลำดับ");
  await expect(page.locator('[data-day-drop="0"]')).toContainText("2026-10-04");
  await page.getByRole("button", { name: "เรียงวันตามวันที่" }).click();
  await expect(page.locator('[data-day-drop="0"]')).toContainText("2026-10-03");
  await expect(page.locator('[data-day-drop="1"]')).toContainText("2026-10-04");
  await expect(page.getByRole("button", { name: "เรียงวันตามวันที่" })).toHaveCount(0);
});

test("ปักตะกร้า: products saved in admin show at the end of every journey, with a tab", async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole("heading", { name: "ผู้อ่าน" })).toBeVisible();
  await page.getByRole("link", { name: "ปักตะกร้า" }).first().click();
  await expect(page.getByRole("heading", { name: "ปักตะกร้า", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "+ เพิ่มสินค้า" }).click();
  await page.getByLabel("ชื่อสินค้า").fill("ไฟฉายคาดหัว");
  await page.getByLabel("ลิงก์ Shopee", { exact: true }).fill("javascript:alert(1)");
  await expect(page.getByText("ลิงก์ต้องขึ้นต้นด้วย https://")).toBeVisible();
  await page.getByLabel("ลิงก์ Shopee", { exact: true }).fill("https://s.shopee.co.th/test123");
  await page.getByLabel("ราคา (ไม่ใส่ก็ได้)").fill("฿290");
  await page.getByRole("button", { name: "บันทึก (ขึ้นเว็บทันที)" }).click();
  await expect(page.getByText("บันทึกแล้ว — แสดงท้ายทุกทริปแล้ว")).toBeVisible();

  for (const slug of ["huai-nam-yen"]) {
    await page.goto(`journeys/${slug}`);
    await expect(page.locator("#shop")).toBeAttached();
    await expect(page.locator(".tb-links a[href='#shop']")).toBeAttached();
    const link = page.locator("#shop a.shop-link");
    await expect(link).toHaveAttribute("href", "https://s.shopee.co.th/test123");
    await expect(link).toHaveAttribute("rel", /sponsored/);
    await expect(link).toContainText("฿290");
  }
});
