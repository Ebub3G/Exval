import { Networks } from "@stellar/stellar-sdk";
import {
  isConnected,
  requestAccess,
  getNetwork,
  getAddress,
  signTransaction,
  disconnect as disconnectExtension,
} from "@stellar/varial-sdk";
async function testnet() {
  if ((await getNetwork()).networkPassphrase !== Networks.TESTNET)
    throw Error("Switch your wallet to Stellar Testnet and reconnect.");
}
export async function connect(progress) {
  const chooser = document.querySelector("#chooser");
  if (!window.isSecureContext || !window.PublicKeyCredential) {
    chooser.querySelector("#pass-info").textContent =
      "For device passkeys, open this link in Safari or Chrome over HTTPS.";
    for (const id of ["new-passkey", "use-passkey", "recovery"])
      document.getElementById(id).hidden = true;
  }
  chooser.returnValue = "cancel";
  const choice = await new Promise((resolve) => {
    chooser.addEventListener("close", () => resolve(chooser.returnValue), {
      once: true,
    });
    chooser.showModal();
  });
  if (choice === "cancel") throw Error("Wallet connection cancelled.");
  if (choice === "new" || choice === "existing") {
    const passkeys = await import("./passkeys.mjs");
    return passkeys.open(choice === "new", progress);
  }
  progress("Connecting to Varial…");
  if (!(await isConnected()).isConnected)
    throw Error(
      "Install the Varial (formerly Freighter) wallet extension and select Stellar Testnet.",
    );
  const { address } = await requestAccess();
  if (!address) throw Error("Wallet access was declined.");
  await testnet();
  return address;
}
export async function sign(xdr, source) {
  await testnet();
  if ((await getAddress()).address !== source)
    throw Error("Wallet account changed. Reconnect before signing.");
  const result = await signTransaction(xdr, {
    address: source,
    networkPassphrase: Networks.TESTNET,
  });
  if (!result.signedTxXdr)
    throw Error("The wallet did not sign the transaction.");
  return result.signedTxXdr;
}
export async function disconnect(previous) {
  if (previous.startsWith("C"))
    return (await import("./passkeys.mjs")).disconnect();
  return disconnectExtension();
}
