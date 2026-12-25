import { rpcTransport } from "./rpc.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || "/usr/bin/chromium",
});
try {
  const page = await browser.newPage();
  await rpcTransport(page);
  page.on("pageerror", (e) => console.log("exception", e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 240));
  });
  await page.goto("http://127.0.0.1:4173/");
  await page.waitForSelector("#amount", { timeout: 5000 });
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: "target/screens/create" + width + ".png",
      fullPage: true,
    });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth === innerWidth,
      ),
    );
  }
  await page.click("#wallet");
  await page.waitForSelector("#message.error", { timeout: 10000 });
  assert.match(await page.innerText("#message"), /Varial/);
  await page.fill("#amount", "0");
  await page.click("#action");
  assert.match(await page.innerText("#message"), /amount|range/i);
  await page.click("#find");
  await page.fill("#number", "4");
  await page.click("#action");
  await page.waitForSelector("h1", { timeout: 15000 });
  console.log(await page.innerText("main"));
  assert.match(await page.innerText("main"), /Payment receipt/);
} finally {
  await browser.close();
}
