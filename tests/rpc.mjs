// In proxied CI, use Node's system CA store for the live RPC requests.
export async function rpcTransport(page) {
  if (!process.env.NODE_USE_SYSTEM_CA) return;
  await page.route("https://soroban-testnet.stellar.org/**", async (route) => {
    const response = await fetch("https://soroban-testnet.stellar.org/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: route.request().postData(),
    });
    await route.fulfill({
      status: response.status,
      contentType: "application/json",
      body: await response.text(),
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
}
