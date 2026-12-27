import {
  Address,
  Contract,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  rpc,
} from "@stellar/stellar-sdk";
import deployment from "../deployment.json" with { type: "json" };
export const contract = deployment.deploy.value;
const server = new rpc.Server("https://soroban-testnet.stellar.org");
const invoice = new Contract(contract),
  router = new Contract(deployment.ids.router);
const { usdc, xlm } = deployment.ids;
const addr = (a) => new Address(a).toScVal();
const num = (n, type = "i128") => nativeToScVal(n, { type });
const idVal = (id) => num(BigInt(id), "u64");
const scale = 10000000n;
export function units(text) {
  if (!/^\d{1,32}(\.\d{0,7})?$/.test(text))
    throw Error("Enter a positive amount with up to 7 decimal places.");
  const [whole, f = ""] = text.split(".");
  const value = BigInt(whole) * scale + BigInt(f.padEnd(7, "0"));
  if (value <= 0n || value >= 2n ** 127n)
    throw Error("Amount is outside the allowed range.");
  return value;
}
export function show(n) {
  const fraction = String(n % scale)
    .padStart(7, "0")
    .replace(/0+$/, "");
  return (n / scale).toLocaleString("en-US") + (fraction ? "." + fraction : "");
}
export const assemble = rpc.assembleTransaction;
export async function simulate(op, source = deployment.deployer) {
  const account = await server.getAccount(source);
  const tx = new TransactionBuilder(account, {
    fee: "1000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(op)
    .setTimeout(120)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(sim))
    throw Error(
      source === deployment.deployer
        ? "Unable to read this invoice or quote. Check the ID and available liquidity."
        : "Simulation failed. Check your balance, invoice status and quote.",
    );
  return { tx, sim, value: scValToNative(sim.result.retval) };
}
export async function load(id) {
  const { value } = await simulate(invoice.call("get_invoice", idVal(id)));
  if (value.token !== usdc) throw Error("Unsupported invoice token.");
  return { ...value, id, status: value.status[0] };
}
export async function quote(amount, asset) {
  if (asset === "USDC") return { cost: amount, max: amount };
  const path = nativeToScVal([new Address(xlm), new Address(usdc)]);
  const {
    value: [cost, out],
  } = await simulate(router.call("router_get_amounts_in", num(amount), path));
  if (out !== amount || cost <= 0n) throw Error("Quote unavailable.");
  return { cost, max: cost + (cost + 99n) / 100n };
}
export const createOp = (receiver, value, seconds) =>
  invoice.call(
    "create_invoice",
    addr(receiver),
    addr(usdc),
    num(value),
    idVal(Math.floor(Date.now() / 1000) + seconds),
  );
export const payOp = (id, payer, asset, max) =>
  invoice.call(
    "pay",
    idVal(id),
    addr(payer),
    addr(asset === "XLM" ? xlm : usdc),
    num(max),
  );
export const cancelOp = (id) => invoice.call("cancel", idVal(id));
export async function submit(source, op, sign, progress = () => {}) {
  const { tx, sim } = await simulate(op, source);
  const ready = rpc.assembleTransaction(tx, sim).build();
  progress("Confirm in your wallet");
  const signed = TransactionBuilder.fromXDR(
    await sign(ready.toXDR(), source),
    Networks.TESTNET,
  );
  if (
    signed.hash().toString("hex") !== ready.hash().toString("hex") ||
    !signed.signatures.length
  )
    throw Error("Wallet returned a different or unsigned transaction.");
  return broadcast(signed, progress);
}
export async function broadcast(signed, progress) {
  progress("Confirming on Stellar…");
  const sent = await server.sendTransaction(signed);
  if (!["PENDING", "DUPLICATE"].includes(sent.status))
    throw Error("Submission rejected. Refresh and check the invoice.");
  const result = await server.pollTransaction(sent.hash);
  if (result.status !== "SUCCESS")
    throw Error(
      "Payment or invoice unconfirmed. Check transaction " +
        sent.hash +
        " before retrying.",
    );
  return {
    hash: sent.hash,
    ledger: result.ledger,
    value: scValToNative(result.returnValue),
    fee: result.resultXdr.feeCharged,
  };
}
export async function receipt(id) {
  const health = await server.getHealth();
  const topics = [nativeToScVal("paid", { type: "symbol" }), idVal(id)].map(
    (t) => t.toXDR("base64"),
  );
  // RPC can return an empty page after scanning 10,000 ledgers. Search
  // newest first, with an exclusive upper bound on each older window.
  const first = Math.max(deployment.deploy.ledger, health.oldestLedger + 10);
  let event;
  for (let end = health.latestLedger + 1; end > first;) {
    const startLedger = Math.max(first, end - 10000);
    const result = await server.getEvents({
      startLedger,
      ...(end <= health.latestLedger ? { endLedger: end } : {}),
      filters: [
        { type: "contract", contractIds: [contract], topics: [topics] },
      ],
    });
    event = result.events.find((e) => e.inSuccessfulContractCall !== false);
    if (event) break;
    end = startLedger;
  }
  if (!event) return null;
  const data = scValToNative(event.value);
  return {
    hash: event.txHash,
    spent: data.spent,
    asset: data.token_in === usdc ? "USDC" : "XLM",
    payer: data.payer,
    delivered: data.delivered,
  };
}
