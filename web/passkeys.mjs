import { SmartAccountKit, IndexedDBStorage } from "smart-account-kit";
import {
  Keypair,
  Networks,
  Operation,
  xdr,
  Contract,
  Address,
  nativeToScVal,
  scValToNative,
} from "@stellar/stellar-sdk";
import deployment from "../deployment.json" with { type: "json" };
import { simulate, broadcast, assemble, load } from "./chain.mjs";

const storage = new IndexedDBStorage();
// Published testnet defaults from stellar/smart-account-kit/demo/.env.example.
const kit = new SmartAccountKit({
  rpcUrl: "https://soroban-testnet.stellar.org",
  networkPassphrase: Networks.TESTNET,
  accountWasmHash:
    "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1",
  webauthnVerifierAddress:
    "CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F",
  storage,
  rpName: "Exact Arrival",
  indexerUrl: false,
});

// Disposable testnet fee source. It never owns or controls the passkey wallet.
let channel;
async function fees(progress) {
  if (!channel) {
    progress("Requesting testnet fees from Friendbot…");
    const key = Keypair.random();
    const response = await fetch(
      "https://friendbot.stellar.org/?addr=" + key.publicKey(),
    );
    if (!response.ok)
      throw Error("Friendbot could not fund testnet fees. Try again later.");
    channel = key;
  }
  return channel;
}
async function send(op, key, progress) {
  const { tx, sim } = await simulate(op, key.publicKey());
  const ready = assemble(tx, sim).build();
  ready.sign(key);
  return broadcast(ready, progress);
}
export async function open(create, progress) {
  if (create) {
    progress("Save a passkey on this device…");
    const wallet = await kit.createWallet(
      "Exact Arrival",
      "Test-" + crypto.randomUUID().slice(0, 8),
      {
        autoSubmit: false,
        authenticatorSelection: {
          residentKey: "required",
          userVerification: "required",
        },
      },
    );
    const key = await fees(progress);
    progress("Creating your Stellar smart wallet…");
    const { func, auth } = wallet.relayerPayload;
    const r = await send(
      Operation.invokeHostFunction({
        func: xdr.HostFunction.fromXdr(func, "base64"),
        auth: auth.map((a) =>
          xdr.SorobanAuthorizationEntry.fromXdr(a, "base64"),
        ),
      }),
      key,
      progress,
    );
    if (r.value !== wallet.contractId)
      throw Error("Unexpected deployed wallet address.");
    await storage.update(wallet.credentialId, {
      deploymentStatus: "deployed",
      deploymentTransactionHash: r.hash,
      creationTransactionHash: r.hash,
      creationLedger: r.ledger,
    });
    await kit.connectWallet({ credentialId: wallet.credentialId });
    progress("Adding 5,000 test XLM…");
    await send(
      new Contract(deployment.ids.xlm).call(
        "transfer",
        new Address(key.publicKey()).toScVal(),
        new Address(wallet.contractId).toScVal(),
        nativeToScVal(50000000000n, { type: "i128" }),
      ),
      key,
      progress,
    );
  } else {
    progress("Choose your Exact Arrival passkey…");
    await kit.connectWallet({ prompt: true, fresh: true });
  }
  if (!kit.contractId) throw Error("No passkey wallet connected.");
  return kit.contractId;
}
export async function submit(source, op, progress) {
  if (kit.contractId !== source) throw Error("Reconnect your passkey wallet.");
  const key = await fees(progress);
  const { sim } = await simulate(op, key.publicKey());
  const auth = sim.result.auth;
  if (auth.length !== 1) throw Error("Unexpected authorization request.");
  const { credentials, rootInvocation } = auth[0];
  const signer = credentials.addressV2 ?? credentials.address;
  const call = op.body.invokeHostFunctionOp.hostFunction.invokeContract;
  if (
    !signer ||
    Address.fromScAddress(signer.address).toString() !== source ||
    rootInvocation.function.contractFn?.toXdr("base64") !== call.toXdr("base64")
  )
    throw Error(
      "The requested authorization does not match this invoice action.",
    );
  // Each authorized invocation needs its own context. Only the default
  // rule (0) is installed on wallets created by this app.
  const contextRuleIds = [0];
  const children = rootInvocation.subInvocations;
  function check(node, target, method, count) {
    const fn = node?.function.contractFn;
    if (
      !fn ||
      Address.fromScAddress(fn.contractAddress).toString() !== target ||
      String(fn.functionName) !== method ||
      node.subInvocations.length !== count
    )
      throw Error("Unexpected contract call. Refresh the invoice.");
    contextRuleIds.push(0);
    return fn.args.map((v) => scValToNative(v));
  }
  if (String(call.functionName) === "pay") {
    const [id, payer, token, max] = call.args.map((v) => scValToNative(v));
    const { xlm, router, pair, usdc } = deployment.ids;
    const swap = token === xlm;
    const invoice = await load(String(id));
    if (payer !== source || children.length !== (swap ? 2 : 1))
      throw Error("Unexpected payment request.");
    if (swap) {
      const [out, limit, path, to, expiry] = check(
        children[0],
        router,
        "swap_tokens_for_exact_tokens",
        1,
      );
      const [from, pool, cost] = check(
        children[0].subInvocations[0],
        xlm,
        "transfer",
        0,
      );
      if (
        out !== invoice.amount ||
        limit !== max ||
        String(path) !== [xlm, usdc].join(",") ||
        to !== source ||
        expiry !== invoice.expiry ||
        from !== source ||
        pool !== pair ||
        cost <= 0n ||
        cost > max
      )
        throw Error("The swap differs from the approved invoice.");
    }
    const [from, to, amount] = check(children.at(-1), usdc, "transfer", 0);
    if (from !== source || to !== invoice.receiver || amount !== invoice.amount)
      throw Error("Unexpected invoice delivery.");
  } else if (children.length)
    throw Error("Unexpected additional authorization.");
  progress("Confirm with your passkey…");
  const signed = await kit.signAuthEntry(auth[0], { contextRuleIds });
  return send(
    Operation.invokeHostFunction({
      func: op.body.invokeHostFunctionOp.hostFunction,
      auth: [signed],
    }),
    key,
    progress,
  );
}
export async function disconnect() {
  channel = undefined;
  await kit.disconnect();
}
