# Exact Arrival

**Ask for 500, receive exactly 500.** A receiver requests a fixed amount of Soroswap test USDC on Stellar Testnet. A separate payer sends that token directly or spends XLM up to a signed limit. If settlement fails, the asset transfers and invoice update roll back together. Stellar can still charge a network fee.

Built for **Stellar Hacks: Full Orbit**. [Invoice #1](https://stellar.expert/explorer/testnet/tx/d01cd1853ff96d2515b285ac4a14d8d439cd21777c9cd509865df26a07f6c626) delivered 500 test USDC directly. [Invoice #2](https://stellar.expert/explorer/testnet/tx/aeebf1c6722315bac37d125094f43933b3459f27c112afbc893f5cc71516a099) delivered another 500 through Soroswap.

## Run the app

Use Node.js 24 with npm from the repository root. The app already points to the deployed contract in [deployment.json](deployment.json). Reading a receipt requires internet access only.

```sh
npm ci
npm run dev
```

Open the local URL Vite prints. Select **Find invoice** and enter **2** to review the XLM payment, or **1** for direct payment. The receipt links to Stellar Expert while the payment event is available.

### Try a new payment

1. Use two distinct accounts in separate browser profiles with the [Varial wallet extension](https://docs.varialwallet.com/) (formerly Freighter). Select **Stellar Testnet** and fund both accounts with test XLM using [Stellar Lab](https://lab.stellar.org/). Both need XLM for fees.
2. As the receiver, connect the wallet, enter **1** USDC, choose an expiry and sign **Create invoice**. Copy the link or scan the QR code. A localhost link only works on the machine serving it. For another device, serve the build at a reachable HTTPS origin before creating the link.
3. Open the link as the payer. Check the recipient and amount. Choose **XLM** to start with test XLM alone. For **USDC**, first acquire the exact test token listed below through Soroswap on testnet. Tokens with the same ticker can have different issuers or contract IDs.
4. Review the quote and maximum spend, then sign **Pay invoice**. Check the receipt and explorer transaction. Create a fresh invoice to try the other payment path. The receiver can cancel an open invoice from its share page.

To preview the production build, run `npm run build` followed by `npm run preview`. The static files are in `web/dist/`. Routes use URL fragments such as `#/pay/2`, so a static host can serve the app from its root without route rewrites.

## Architecture

The [Vite app](web/app.mjs) calls [Stellar RPC](https://soroban-testnet.stellar.org) through the [JavaScript SDK](web/chain.mjs). The [wallet adapter](web/wallet.mjs) checks the network and signing account. The app simulates the invocation and checks that the wallet returned the same transaction body before submitting it. No application server or private keys are required in the frontend.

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
