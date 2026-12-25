// Opt-in live test. Only use independently funded disposable testnet keys.
import assert from "node:assert/strict";
import { TransactionBuilder, Networks } from "@stellar/stellar-sdk";
import helpers from "../scripts/testnet.cjs";
import {
  createOp,
  payOp,
  submit,
  load,
  receipt,
  quote,
  units,
} from "../web/chain.mjs";
const {
  account,
  addr,
  amount,
  u64,
  router,
  read,
  send,
  usd,
  xlm,
  path,
  server,
  json,
} = helpers;
const payer = account("payer"),
  receiver = account("receiver");
assert.notEqual(payer.publicKey(), receiver.publicKey());
const value = units("1");
async function run(k, op) {
  return submit(k.publicKey(), op, async (xdr) => {
    const tx = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
    tx.sign(k);
    return tx.toXDR();
  });
}
const balance = (k, t) => read(k, t.call("balance", addr(k)));
const before = async () =>
  Promise.all([
    balance(receiver, usd),
    balance(payer, usd),
    balance(payer, xlm),
  ]);
const limit = await quote(value, "XLM");
assert(limit.max < units("50"));
const setup = await send(
  payer,
  router.call(
    "swap_tokens_for_exact_tokens",
    amount(value),
    amount(limit.max),
    path,
    addr(payer),
    u64(BigInt((await server.getLatestLedger()).closeTime) + 300n),
  ),
  "setup",
);
const results = { setup };
for (const asset of ["USDC", "XLM"]) {
  const create = await run(
    receiver,
    createOp(receiver.publicKey(), value, 3600),
  );
  console.error("Created", create);
  const id = create.value;
  assert.equal((await load(id)).status, "Open");
  const start = await before();
  const q = await quote(value, asset);
  assert(q.max < units("50"));
  const payment = await run(payer, payOp(id, payer.publicKey(), asset, q.max));
  console.error("Paid", payment);
  const end = await before();
  assert.equal(end[0] - start[0], value);
  assert.equal(start[1] - end[1], asset === "USDC" ? value : 0n);
  assert.equal(
    start[2] - end[2],
    payment.fee + (asset === "XLM" ? payment.value : 0n),
  );
  assert(payment.value <= q.max);
  assert.equal((await load(id)).status, "Paid");
  const record = await receipt(id);
  assert.equal(record.hash, payment.hash);
  assert.equal(record.spent, payment.value);
  assert.equal(record.asset, asset);
  results[asset] = { create, start, q, payment, end, record };
}
console.log(json(results));
