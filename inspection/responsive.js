async (page) => {
  const out = [];
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [name, url] of [
    ["mobile-dashboard", "/fitness-center/dashboard/"],
    ["mobile-members", "/merchant/fitness-centers/customers/"],
    ["mobile-add-member", "/fitness-center/customer/basic-information/"]
  ]) {
    await page.goto("https://www.yourdigitallift.com" + url, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: "/home/oem/Desktop/ydl/inspection/full/" + name + ".png", fullPage: false });
    out.push(name);
  }
  const menuButtons = await page.$$eval("button, a", els => els.filter(e => e.offsetParent !== null && /menu|toggle/i.test(e.className + " " + (e.getAttribute("aria-label") || ""))).slice(0, 10).map(e => ({ tag: e.tagName, cls: e.className, txt: (e.textContent || "").trim().slice(0, 40), html: e.outerHTML.slice(0, 200) })));
  return { out, menuButtons };
}
