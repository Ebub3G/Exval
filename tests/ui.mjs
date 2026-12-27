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
  await page.fill("#amount", "125");
  assert.match(await page.innerText("#promise"), /125.*125/s);
  await page.context().setOffline(true);
  await page.click('a[href="#/example/xlm"]');
  await page.waitForSelector(".delivered");
  assert.match(
    await page.innerText("#view"),
    /500 USDC.*4,303.4176926 XLM.*4,346.4518696 XLM.*43.034177 XLM/s,
  );
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    320,
  );
  await page.screenshot({ path: "target/screens/example.png", fullPage: true });
  await page.click('a[href="#/example/usdc"]');
  await page.waitForSelector('a[href="#/example/xlm"]');
  assert.match(await page.innerText("#view"), /Payer spent\s+500 USDC/);
  await page.context().setOffline(false);
  await page.click(".brand");
  await page.waitForSelector("#amount");
  await page.click("#wallet");
  await page.click("#extension");
  await page.waitForSelector("#message.error", { timeout: 10000 });
  assert.match(await page.innerText("#message"), /Varial/);
  await page.fill("#amount", "0");
  await page.click("#action");
  assert.match(await page.innerText("#message"), /amount|range/i);
  await page.click("#find");
  await page.fill("#number", "4");
  await page.click("#action");
  await page.waitForSelector("#view h1", { timeout: 15000 });
  console.log(await page.innerText("main"));
  assert.match(await page.innerText("main"), /Payment receipt/);
  // #4 and #11 are over 20,000 ledgers apart. Both links must survive
  // navigation without access to the payer's in-memory confirmation.
  for (const [id, hash] of [
    ["4", "e5fc65162986a69d1cf3a81cfebc2deb1552e4e2e53c91cbdaf59b4bb77196dc"],
    ["11", "7da53860ad32decf5814679a820a6496b526a8cb59bcb708ecb350573822c2ff"],
  ]) {
    await page.goto("http://127.0.0.1:4173/#/receipt/" + id);
    await page.reload();
    await page.waitForSelector(".success");
    assert.equal(
      await page.getAttribute("a.primary", "href"),
      "https://stellar.expert/explorer/testnet/tx/" + hash,
    );
  }
} finally {
  await browser.close();
}
