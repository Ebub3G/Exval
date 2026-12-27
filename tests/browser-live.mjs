// Run explicitly with disposable testnet keys. The production app never loads this adapter.
import { chromium } from "playwright-core";
import { build, preview } from "vite";
import { TransactionBuilder, Networks } from "@stellar/stellar-sdk";
import { rpcTransport } from "./rpc.mjs";
import helpers from "../scripts/testnet.cjs";
import { units, quote } from "../web/chain.mjs";
import assert from "node:assert/strict";
import jsQR from "jsqr";
const { account, addr, amount, u64, router, read, send, usd, path, server } =
  helpers;
const payer = account("payer"),
  receiver = account("receiver");
const config = {
  root: "web",
  logLevel: "error",
  build: { outDir: "../target/ui-test" },
};
await build({
  ...config,
  plugins: [
    {
      name: "disposable-wallet",
      enforce: "pre",
      load(id) {
        if (id.endsWith("/web/wallet.mjs"))
          return "export const connect=()=>window.testAddress(),sign=xdr=>window.testSign(xdr),disconnect=async()=>{}";
      },
    },
  ],
});
const app = await preview({
  ...config,
  preview: { host: "127.0.0.1", port: 4191, strictPort: true },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || "/usr/bin/chromium",
});
const base = "http://127.0.0.1:4191/";
async function tab(k) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await rpcTransport(p);
  await p.exposeFunction("testAddress", () => k.publicKey());
  await p.exposeFunction("testSign", (xdr) => {
    assert(p.url().startsWith(base));
    const tx = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
    assert.equal(tx.source, k.publicKey());
    tx.sign(k);
    p.lastHash = Buffer.from(tx.hash()).toString("hex");
    return tx.toXDR();
  });
  p.on("pageerror", (e) => console.error(e.message));
  p.setDefaultTimeout(45000);
  return p;
}
try {
  const r = await tab(receiver),
    p = await tab(payer);
  const size = units("1");
  if ((await read(payer, usd.call("balance", addr(payer)))) < size) {
    const q = await quote(size, "XLM");
    assert(q.max < units("50"));
    await send(
      payer,
      router.call(
        "swap_tokens_for_exact_tokens",
        amount(size),
        amount(q.max),
        path,
        addr(payer),
        u64(BigInt((await server.getLatestLedger()).closeTime) + 300n),
      ),
      "setup",
    );
  }
  for (const asset of ["USDC", "XLM"]) {
    await r.goto(base + "#/");
    await r.fill("#amount", "1");
    await r.click("#action");
    await r.waitForSelector(".qr");
    const pixels = await r.locator(".qr").evaluate((img) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = img.naturalWidth;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      return {
        w: canvas.width,
        data: Array.from(
          ctx.getImageData(0, 0, canvas.width, canvas.height).data,
        ),
      };
    });
    const url = jsQR(
      new Uint8ClampedArray(pixels.data),
      pixels.w,
      pixels.w,
    ).data;
    assert.equal(url, r.url().replace("/share/", "/pay/"));
    console.log(asset, url);
    await r.screenshot({ path: "target/screens/share.png", fullPage: true });
    await p.goto(url);
    await p.click("#" + asset);
    if (asset === "XLM") {
      await p.waitForSelector("#action:enabled");
      await p.waitForSelector("#refresh", { timeout: 75000 });
      assert(await p.isDisabled("#action"));
      await p.click("#refresh");
    }
    await p.waitForSelector("#action:enabled");
    assert.match(await p.innerText("#quote"), /Maximum spend/);
    console.log(await p.innerText("#quote"));
    await p.screenshot({
      path: "target/screens/pay-" + asset + ".png",
      fullPage: true,
    });
    await p.click("#action");
    await p.waitForSelector(".success");
    assert.match(await p.innerText("main"), /1 USDC/);
    const href = await p.getAttribute(".success ~ a.primary", "href");
    assert.equal(
      href,
      "https://stellar.expert/explorer/testnet/tx/" + p.lastHash,
    );
    console.log(href);
    await p.screenshot({ path: "target/screens/receipt.png", fullPage: true });
  }
} catch (e) {
  for (const c of browser.contexts())
    for (const p of c.pages()) console.error(await p.innerText("body"));
  throw e;
} finally {
  await browser.close();
  app.httpServer.close();
}
