import { Networks } from "@stellar/stellar-sdk";
import {
  isConnected,
  requestAccess,
  getNetwork,
  getAddress,
  signTransaction,
  disconnect,
} from "@stellar/varial-sdk";
async function testnet() {
  if ((await getNetwork()).networkPassphrase !== Networks.TESTNET)
    throw Error("Switch your wallet to Stellar Testnet and reconnect.");
}
export async function connect() {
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
export { disconnect };
