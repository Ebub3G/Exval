# Exact Arrival

**Ask for 500, receive exactly 500.** A receiver requests a fixed amount of Soroswap test USDC on Stellar Testnet. A separate payer sends that token directly or spends XLM up to a signed limit. If settlement fails, the asset transfers and invoice update roll back together. Stellar can still charge a network fee.

Built for **Stellar Hacks: Full Orbit**. [Invoice #1](https://stellar.expert/explorer/testnet/tx/d01cd1853ff96d2515b285ac4a14d8d439cd21777c9cd509865df26a07f6c626) delivered 500 test USDC directly. [Invoice #2](https://stellar.expert/explorer/testnet/tx/aeebf1c6722315bac37d125094f43933b3459f27c112afbc893f5cc71516a099) delivered another 500 through Soroswap.

[Open the public app](https://exact-arrival.workspace-473844.chatgpt.site/) · [Direct receipt](https://exact-arrival.workspace-473844.chatgpt.site/#/receipt/1) · [XLM receipt](https://exact-arrival.workspace-473844.chatgpt.site/#/receipt/2)

**Review without a wallet** · [XLM payment](https://exact-arrival.workspace-473844.chatgpt.site/#/example/xlm) · [Direct payment](https://exact-arrival.workspace-473844.chatgpt.site/#/example/usdc) · [90-second walkthrough](DEMO.md)

The two examples use [recorded testnet balances](settlements.json). Compare the request with the receiver’s balance increase, then check the payer’s spending cap and separate network fee. These examples remain available after the app loads even if RPC history expires.

## Run the app

Use Node.js 24 with npm from the repository root. The app already points to the deployed contract in [deployment.json](deployment.json). Reading a receipt requires internet access only.

```sh
npm ci
npm run dev
```

Open the local URL Vite prints. Select **Find invoice** and enter **2** to review the XLM payment, or **1** for direct payment. The receipt links to Stellar Expert while the payment event is available.

### Try a new payment

1. Use two separate browser profiles over HTTPS or localhost. Choose **Connect wallet → Create a passkey wallet**. Save the passkey and wait for deployment and 5,000 test XLM. Repeat in the other profile. Use **Use existing passkey** on subsequent visits from the same profile. Alternatively use [Varial](https://docs.varialwallet.com/) on Stellar Testnet with funded accounts.
2. As the receiver, connect the wallet, enter **1** USDC, choose an expiry and sign **Create invoice**. Copy the link or scan the QR code. A localhost link only works on the machine serving it. For another device, serve the build at a reachable HTTPS origin before creating the link.
3. Open the link as the payer. Check the recipient and amount. Choose **XLM** to start with test XLM alone. For **USDC**, first acquire the exact test token listed below through Soroswap on testnet. Tokens with the same ticker can have different issuers or contract IDs.
4. Review the quote and maximum spend, then sign **Pay invoice**. The app requires a refresh after 60 seconds on an XLM quote. Check the updated maximum before proceeding. Check the receipt and explorer transaction. Create a fresh invoice to try the other payment path. The receiver can cancel an open invoice from its share page.

To preview the production build, run `npm run build` followed by `npm run preview`. The static files are in `web/dist/`. Routes use URL fragments such as `#/pay/2`, so a static host can serve the app from its root without route rewrites.

## Architecture

The [Vite app](web/app.mjs) calls [Stellar RPC](https://soroban-testnet.stellar.org) through the [JavaScript SDK](web/chain.mjs). The [wallet adapter](web/wallet.mjs) checks the network and signing account. The app simulates the invocation and checks that the wallet returned the same transaction body before submitting it. The extension path requires no application server or bundled secrets.

### Passkey smart wallets

[Smart Account Kit](https://github.com/stellar/smart-account-kit) creates a separate Soroban account per WebAuthn passkey. The [integration](web/passkeys.mjs) pins the account WASM hash and verifier published in [Stellar’s demo configuration](https://github.com/stellar/smart-account-kit/blob/main/demo/.env.example). The existing invoice contract accepts these C-addresses unchanged. Creating a passkey does not import an extension wallet.

The browser generates a disposable fee key in memory. Friendbot funds that account, which submits the kit’s signed deployment and transfers 5,000 test XLM to the smart wallet. A new session may need another Friendbot request. The fee key cannot authorize spending from the wallet. The app checks the expected signer, invoice call, nested token transfers and swap before asking for passkey approval. Each invocation uses the wallet’s default rule. The app simulates again with signed authorization before submitting.

**Testnet only.** The app uses the same site origin and IndexedDB wallet records to reconnect. Keep your passkey and browser profile. Clearing site data, changing domains, private browsing or losing the passkey can prevent access. Cross-device discovery and recovery are disabled. Friendbot availability and rate limits affect setup. The SDK has not been independently audited. Use a standalone browser if the embedded browser blocks passkeys.

| [Soroban contract](src/lib.rs) call | Authorization and effect |
| --- | --- |
| `create_invoice(receiver, token, amount, expiry) → id` | Receiver authorizes a positive test USDC amount and future expiry. Emits `created`. |
| `get_invoice(id)` | Public read of receiver, token, amount, expiry and status. |
| `pay(id, payer, token_in, max_in) → spent` | A distinct payer authorizes settlement. Only an open, unexpired invoice can become paid. Emits `paid`. |
| `cancel(id)` | Receiver alone can cancel an open, unexpired invoice. Emits `cancelled`. |

Amounts are integer base units with seven decimal places. Expiry is an exclusive Unix timestamp in seconds. The contract checks arithmetic, stores the ID counter in instance storage and keeps each invoice in persistent storage. Writes extend the invoice and instance TTL when below half the target, capped at the smaller of 1,555,200 ledgers and the network maximum. Archived entries may need restoration.

### How exact delivery works

- **Direct USDC** transfers the invoice amount from payer to receiver if the cap covers it.
- **XLM** uses Soroswap's [router](https://docs.soroswap.finance/amm/technical-reference/contracts/soroswap-router). The app calls `router_get_amounts_in` and adds 1% to the quote, rounding the allowance up to a base unit. The contract calls `swap_tokens_for_exact_tokens` with the signed cap, fixed XLM → USDC path, payer and invoice expiry.
- The router debits and credits the payer. The contract checks the swap result and the payer's USDC increase before forwarding the exact amount to the receiver. It checks the receiver's increase and payer's input decrease before marking the invoice paid. Unspent input stays with the payer.
- All payment operations share one invocation. The invoice contract has no administrator, withdrawal method or configurable router. It uses Soroswap's existing exact-output functionality.

## Stellar Testnet deployment

| Contract | Address on Stellar Expert |
| --- | --- |
| Exact Arrival | [`CCATX7PFOSATJNH7V3HJWUPE325ATHKFYTINK7BGZ7PNSIN33VFXVUSU`](https://stellar.expert/explorer/testnet/contract/CCATX7PFOSATJNH7V3HJWUPE325ATHKFYTINK7BGZ7PNSIN33VFXVUSU) |
| Soroswap router | [`CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD`](https://stellar.expert/explorer/testnet/contract/CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD) |
| Soroswap factory | [`CDP3HMUH6SMS3S7NPGNDJLULCOXXEPSHY4JKUKMBNQMATHDHWXRRJTBY`](https://stellar.expert/explorer/testnet/contract/CDP3HMUH6SMS3S7NPGNDJLULCOXXEPSHY4JKUKMBNQMATHDHWXRRJTBY) |
| XLM / test USDC pair | [`CDVAIOYHCD4RUSLQNVFI7RIZBFT2JZMJWM4RTOLQZQXL4QAVXU5RFKDB`](https://stellar.expert/explorer/testnet/contract/CDVAIOYHCD4RUSLQNVFI7RIZBFT2JZMJWM4RTOLQZQXL4QAVXU5RFKDB) |
| Native XLM | [`CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`](https://stellar.expert/explorer/testnet/contract/CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC) |
| Soroswap test USDC | [`CB3TLW74NBIOT3BUWOZ3TUM6RFDF6A4GVIRUQRQZABG5KPOUL4JJOV2F`](https://stellar.expert/explorer/testnet/contract/CB3TLW74NBIOT3BUWOZ3TUM6RFDF6A4GVIRUQRQZABG5KPOUL4JJOV2F) |

Deployment ledger **6,442,276**. Optimized Wasm SHA-256 `f03a7470072388b80aa3dd80379187573bd38e875de5c57c91e697688843cc2a`.

See the [deployment record](deployment.json), [Soroswap deployment manifest](https://github.com/soroswap/core/blob/main/public/testnet.contracts.json) and [token list](https://github.com/soroswap/core/blob/main/public/tokens.json). The addresses above identify the tested deployment on 25 December 2026.

## Transaction evidence

All links below are testnet transaction hashes. The standalone proof predates the invoice deployment.

| Operation | Transaction |
| --- | --- |
| Standalone exact-output swap | [`48093fe5206322b6084ffea7160476af0aa54b21764909ca0fac8baf9ad23b55`](https://stellar.expert/explorer/testnet/tx/48093fe5206322b6084ffea7160476af0aa54b21764909ca0fac8baf9ad23b55) |
| Upload Wasm | [`bd4c74911544134cb586eafbfd21ae96d32c576dec8dd1d7544c0fbf49be3ca8`](https://stellar.expert/explorer/testnet/tx/bd4c74911544134cb586eafbfd21ae96d32c576dec8dd1d7544c0fbf49be3ca8) |
| Deploy contract | [`a0732bac4714876310c4125e9a6955d02b73117816c6d0f9f231d8d05dba8ebf`](https://stellar.expert/explorer/testnet/tx/a0732bac4714876310c4125e9a6955d02b73117816c6d0f9f231d8d05dba8ebf) |
| Acquire test USDC for #1 | [`29b78422480170d78059e9f4767c93d89b074f9c1512ed531377ca55caaf2696`](https://stellar.expert/explorer/testnet/tx/29b78422480170d78059e9f4767c93d89b074f9c1512ed531377ca55caaf2696) |
| Acquire test USDC for #3 | [`897cbb1124ce8891179303a3a3a722c5dd447a1a89a39e17e8fbb3584857ae6b`](https://stellar.expert/explorer/testnet/tx/897cbb1124ce8891179303a3a3a722c5dd447a1a89a39e17e8fbb3584857ae6b) |
| Acquire test USDC for #5 | [`a0fded8041635d80dfa84b280403fe5a99d0ddb269b61e4103374e32e93395b3`](https://stellar.expert/explorer/testnet/tx/a0fded8041635d80dfa84b280403fe5a99d0ddb269b61e4103374e32e93395b3) |

| Invoice | Payer spent, excluding fee | Received in test USDC | Test |
| --- | ---: | ---: | --- |
| #1 | 500 USDC | 500 | Direct transfer |
| #2 | 4,303.4176926 XLM | 500 | Exact-output swap |
| #3 | 1 USDC | 1 | App transaction code |
| #4 | 8.4710177 XLM | 1 | App transaction code |
| #5 | 1 USDC | 1 | Browser and QR |
| #6 | 8.4720952 XLM | 1 | Browser and QR |

For #2 the signed cap was 4,346.4518696 XLM. The payer retained 43.0341770 XLM of the allowance and paid a separate 0.0021561 XLM network fee. The receiver's USDC balance rose from 500 to 1,000. The payer held zero USDC before and after this payment.

| Invoice | Action | Transaction |
| --- | --- | --- |
| #1 | Created | [`5b466a4fefe93cb3362237be4b1dc8bdcccd065f18e73d91fc60637ab2c218c4`](https://stellar.expert/explorer/testnet/tx/5b466a4fefe93cb3362237be4b1dc8bdcccd065f18e73d91fc60637ab2c218c4) |
| #1 | Paid | [`d01cd1853ff96d2515b285ac4a14d8d439cd21777c9cd509865df26a07f6c626`](https://stellar.expert/explorer/testnet/tx/d01cd1853ff96d2515b285ac4a14d8d439cd21777c9cd509865df26a07f6c626) |
| #2 | Created | [`980194f78975008ace7ff01c044bfc7c24e4fbcd77c7b1f851cdff3e5f74a41b`](https://stellar.expert/explorer/testnet/tx/980194f78975008ace7ff01c044bfc7c24e4fbcd77c7b1f851cdff3e5f74a41b) |
| #2 | Paid | [`aeebf1c6722315bac37d125094f43933b3459f27c112afbc893f5cc71516a099`](https://stellar.expert/explorer/testnet/tx/aeebf1c6722315bac37d125094f43933b3459f27c112afbc893f5cc71516a099) |
| #3 | Created | [`e7120eebed9e5595ad65a7afde1313cfc4dd431cc881e88fd1c24a3f14642051`](https://stellar.expert/explorer/testnet/tx/e7120eebed9e5595ad65a7afde1313cfc4dd431cc881e88fd1c24a3f14642051) |
| #3 | Paid | [`2f281a9433444081b1420ce3f0915a8fb7b41736da4d8dda3268201c343e150f`](https://stellar.expert/explorer/testnet/tx/2f281a9433444081b1420ce3f0915a8fb7b41736da4d8dda3268201c343e150f) |
| #4 | Created | [`21d1df5422b5f733c2c0108fc75ac984910409bba888434ce1fb417e9f8f25dd`](https://stellar.expert/explorer/testnet/tx/21d1df5422b5f733c2c0108fc75ac984910409bba888434ce1fb417e9f8f25dd) |
| #4 | Paid | [`e5fc65162986a69d1cf3a81cfebc2deb1552e4e2e53c91cbdaf59b4bb77196dc`](https://stellar.expert/explorer/testnet/tx/e5fc65162986a69d1cf3a81cfebc2deb1552e4e2e53c91cbdaf59b4bb77196dc) |
| #5 | Created | [`0b6e3107eec256b34e18d1603eddd2cad639d71da0e7ac0e8f8db5bfe5e64d73`](https://stellar.expert/explorer/testnet/tx/0b6e3107eec256b34e18d1603eddd2cad639d71da0e7ac0e8f8db5bfe5e64d73) |
| #5 | Paid | [`a927ac6265ea40d397d3cb957f6016ff9928a02113c1d1b00c38049f47b6f64f`](https://stellar.expert/explorer/testnet/tx/a927ac6265ea40d397d3cb957f6016ff9928a02113c1d1b00c38049f47b6f64f) |
| #6 | Created | [`e5352283f18d3adc49269bdf2552250b51e562d2d7423a3751c3416468e5cb73`](https://stellar.expert/explorer/testnet/tx/e5352283f18d3adc49269bdf2552250b51e562d2d7423a3751c3416468e5cb73) |
| #6 | Paid | [`b9d62a44ee282bd4f885a0dfc097e8fb14ede6c8c1825eaf7bc001662deb55da`](https://stellar.expert/explorer/testnet/tx/b9d62a44ee282bd4f885a0dfc097e8fb14ede6c8c1825eaf7bc001662deb55da) |

The [standalone proof](proof.txt), [balance snapshots](settlements.json), [app integration results](tests/live.json) and [browser receipts](tests/browser-receipts.json) preserve the observed results. The app integration balance arrays are ordered as receiver USDC, payer USDC, payer XLM. JSON amounts and fees use base units.

## Reproduce the checks

### Contract

After `npm ci`, install Rust with rustup and the [Stellar CLI](https://developers.stellar.org/docs/tools/cli). The verified build used Rust 1.101.0, Stellar CLI 30.1.0 and Soroban SDK 30.1.0.

```sh
rustup target add wasm32v1-none
rustup component add rustfmt clippy
./test.sh
cargo fmt --check
cargo clippy --all-targets --locked -- -D warnings
```

[The runner](test.sh) fetches router, factory, pair and test token Wasm from Stellar RPC, checks the hashes in [addresses.json](addresses.json) and builds `target/wasm32v1-none/release/exact_arrival.wasm`. Tests use a local Soroban host, the native Stellar Asset Contract for XLM and a seeded local pool. The runner submits no transactions.

**Results on 25 December 2026** — all 11 [cases](src/test.rs) passed in native Rust and again against optimized Wasm. Formatting and Clippy passed.

| Coverage | Cases |
| --- | --- |
| Delivery and replay | Separate payer and receiver with exact output, direct payment with double-payment rejection |
| Payment failures | Cap one base unit below quote, insufficient pool liquidity, insufficient payer funds, denied final delivery |
| Authorization and validity | Missing authorization with sufficient funds, receiver-only cancellation, expiry boundary, invalid amounts/assets and self-payment |
| Storage and events | ID increments and overflow, TTL extension and lifecycle events |

The denied-delivery test grants the swap permissions but withholds the final transfer authorization. It checks the invoice is still open and balances are unchanged for both assets across the payer, receiver, pool, router and invoice contract. The retry succeeds with the missing authorization.

### Browser

Run `npm run build` and `npm run preview`. With the preview on port 4173, run `node tests/ui.mjs` in a second terminal. Install Chromium and set `CHROME_BIN` if it is outside `/usr/bin/chromium`. The test expects a browser without the extension and reads testnet invoices #4 and #11. Both events must still be in RPC history.

The clean npm install and production build passed. Vite warned that the main JavaScript bundle exceeded 500 kB before compression. Browser checks passed at 320, 390 and 1280 pixels, including amount validation, missing-wallet feedback, offline payment examples and receipt lookup. The separate browser payment run decoded both QR codes and opened them in a payer session. In the cloud test environment, [the test transport](tests/rpc.mjs) used Node's system certificate store for RPC requests.

On 27 December, the browser rerun used separate test signers and verified both explorer links against the signed transaction hashes. The receiver got **1 test USDC** each time. The amounts below exclude network fees.

| Payment | Spent | Maximum |
| --- | --- | --- |
| [Direct #10](https://stellar.expert/explorer/testnet/tx/b5eacde800a6fbe9bb7ef2c1529e21102502a56d20d04cc95aaf53d1f9a1304e) | 1 USDC | 1 USDC |
| [Swap #11](https://stellar.expert/explorer/testnet/tx/7da53860ad32decf5814679a820a6496b526a8cb59bcb708ecb350573822c2ff) | 8.6715813 XLM | 8.7582972 XLM |

The XLM test waited for the quote to expire, checked that payment was disabled and requested a new quote. A separate reload test recovered the transaction links for #4 and #11, over 20,000 ledgers apart.

### Passkey browser test

With Chromium installed and the production preview running at localhost port 4173, run `node tests/passkeys.mjs`. This creates two disposable wallets with virtual WebAuthn authenticators and submits real testnet transactions. It checks reconnect after reload, an XLM payment, a direct payment back using the received USDC, receipt links and cancellation. Physical device prompts require separate verification.

The 27 December testnet run passed. [Invoice #15](https://stellar.expert/explorer/testnet/tx/43ad0d90af7902a032cf07e2ce7248385b8843d0179836c50da1a35ce501f613) spent 8.651432 XLM against an 8.7379464 XLM cap. [Invoice #16](https://stellar.expert/explorer/testnet/tx/497cfd573359ea9cc96567426bb47d7379d70fe7c819a61d2f9043caabe901fe) spent 1 test USDC. Both delivered exactly 1 test USDC. Invoice #17 was cancelled.

### Optional live tests

These commands **submit testnet transactions**. Use two separate funded disposable accounts. Set `TEST_KEYS` to a private directory outside the checkout containing files named `payer` and `receiver`, each holding only its testnet secret seed. Never use mainnet secrets or put seeds in frontend variables. The app itself never needs these files.

```sh
node tests/live.mjs
node tests/browser-live.mjs
```

The first script exercises the app's transaction code and checks balances. The second builds an isolated browser test with a signing adapter and uses port 4191. Each run creates new invoices and depends on current liquidity. Neither script requires redeployment. [The deployment script](scripts/deploy.cjs) is pinned to the recorded Wasm hash and uses a separate `deployer` key if intentionally run.

## Limitations and unfinished work

- **Testnet only.** The USDC token is a Soroswap test asset. Pool prices and fees shown here are historical test data. Only this USDC token and the fixed XLM route are supported. The UI uses a fixed 1% XLM allowance. A changed quote or depleted pool can require a retry.
- **Wallet verification remains open.** Automated browser checks use virtual passkeys and disposable signing keys. The production Varial extension approval flow and physical-device wallet handoff still need a manual check.
- **Receipts depend on RPC history.** The invoice stores status. The payer’s tab keeps confirmed transaction details in memory. After a reload or on another device, transaction links and payer details depend on events, which can age out. Testnet resets can invalidate deployment IDs, recorded links and fixtures. There is no archival indexer or automatic restoration flow.
- **Submission work remains.** The public frontend serves both receipts. Verify the wallet flow on a second device and submit the entry. See the [submission review](SUBMISSION.md). The target is 28 December 2026. The stated deadline is 29 December 2026 at 20:00 UTC.
- **Scope.** Each invoice has one receiver. Split payments are unimplemented. The contract has not undergone an independent security audit.
