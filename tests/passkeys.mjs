// Runs against npm run preview. Creates disposable testnet wallets and payments.
import { chromium } from "playwright-core";
import { rpcTransport } from "./rpc.mjs";
import assert from "node:assert/strict";
import { load, receipt } from "../web/chain.mjs";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || "/usr/bin/chromium",
});
const base = "http://localhost:4173/";
async function wait(p, selector) {
  await p.waitForSelector(selector + ", #message.error");
  if (await p.locator("#message.error").count())
    throw Error(await p.innerText("#message"));
}
async function wallet() {
  const p = await browser.newPage({ viewport: { width: 375, height: 812 } });
  p.setDefaultTimeout(90000);
  const c = await p.context().newCDPSession(p);
  await c.send("WebAuthn.enable");
  await c.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await rpcTransport(p);
  p.on("response", async (res) => {
    if (res.url().includes("soroban-testnet")) {
      const j = await res.json().catch(() => null);
      if (j?.result?.error)
        console.log("simulation", j.result.error.slice(0, 1600));
    }
  });
  if (process.env.NODE_USE_SYSTEM_CA)
    await p.route("https://friendbot.stellar.org/**", async (r) => {
      const res = await fetch(r.request().url());
      await r.fulfill({
        status: res.status,
        headers: { "Access-Control-Allow-Origin": "*" },
        body: await res.text(),
      });
    });
  p.on("pageerror", (e) => console.log(e.message));
  await p.goto(base);
  await p.click("#wallet");
  await p.screenshot({ path: "target/screens/passkey.png" });
  await p.click("#new-passkey");
  await wait(p, "#wallet:enabled");
  const address = await p.innerText("#wallet");
  console.log("connected", address);
  assert.match(address, /^C/);
  return p;
}
try {
  const [a, b] = await Promise.all([wallet(), wallet()]);
  const first = await a.innerText("#wallet");
  await a.reload();
  await a.click("#wallet");
  await a.click("#use-passkey");
  await wait(a, "#wallet:enabled");
  assert.equal(await a.innerText("#wallet"), first);
  console.log("Reconnected", first);
  for (const [receiver, payer, asset] of [
    [a, b, "XLM"],
    [b, a, "USDC"],
  ]) {
    await receiver.goto(base + "#/");
    await receiver.fill("#amount", "1");
    await receiver.click("#action");
    await wait(receiver, ".qr");
    const id = receiver.url().split("/").pop();
    console.log("created", id, asset);
    await payer.goto(base + "#/pay/" + id);
    await payer.click("#" + asset);
    await wait(payer, "#action:enabled");
    console.log(await payer.innerText("#quote"));
    await payer.click("#action");
    await wait(payer, ".success");
    const link = await payer.getAttribute("a.primary", "href");
    console.log(link);
    const inv = await load(id),
      r = await receipt(id);
    assert.equal(inv.status, "Paid");
    assert.notEqual(inv.receiver, r.payer);
    assert.equal(r.asset, asset);
    assert.equal(r.delivered, 10000000n);
    assert(link.endsWith(r.hash));
  }
  await a.goto(base + "#/");
  await a.fill("#amount", "1");
  await a.click("#action");
  await wait(a, ".qr");
  const id = a.url().split("/").pop();
  await a.click("#cancel");
  await wait(a, '#view p:has-text("cancelled")');
  assert.equal((await load(id)).status, "Cancelled");
  console.log("Cancelled", id);
} catch (e) {
  for (const ctx of browser.contexts())
    for (const p of ctx.pages()) console.log(await p.innerText("body"));
  throw e;
} finally {
  await browser.close();
}
