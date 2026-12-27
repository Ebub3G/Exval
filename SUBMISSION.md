# Exact Arrival · Full Orbit submission review

Reviewed 27 December 2026. Target 28 December. Stated deadline 29 December at 20:00 UTC. No entry submitted.

## Short pitch

Ask for 500, receive exactly 500. Exact Arrival lets a freelancer invoice in test USDC while a client pays in USDC or XLM. The payer approves a spending cap. If delivery falls short, the entire payment rolls back.

## Project description

A contractor who invoices in dollars should not have to chase a shortfall because a client holds another asset. Exact Arrival fixes the amount the receiver must get and lets the payer choose how to fund it.

The receiver creates an expiring invoice and shares a QR code or payment link. The payer reviews a quote and spending limit. For XLM payments the Rust contract calls Soroswap's existing exact-output router, checks the swap proceeds and transfers the precise invoice amount. The same invocation checks the balances and marks the invoice paid. A failed settlement can still incur a network fee.

The frontend uses Vite, the Stellar JavaScript SDK and Stellar Smart Account Kit, with Varial available as an alternative. The contract runs on Stellar Testnet. The demo uses a test asset without real monetary value. Two separate accounts demonstrated both 500 USDC paths. Automated browser tests also exercised QR handoff with a test signer. Two virtual WebAuthn authenticators signed both payment paths on testnet. Physical passkeys and real extension signing remain unverified.

[Live app](https://exact-arrival.workspace-473844.chatgpt.site/) · [Direct receipt](https://exact-arrival.workspace-473844.chatgpt.site/#/receipt/1) · [XLM receipt](https://exact-arrival.workspace-473844.chatgpt.site/#/receipt/2) · [Invoice contract](https://stellar.expert/explorer/testnet/contract/CCATX7PFOSATJNH7V3HJWUPE325ATHKFYTINK7BGZ7PNSIN33VFXVUSU)

## Judge walkthrough

Start with the [90-second script](DEMO.md). Open [the XLM example](https://exact-arrival.workspace-473844.chatgpt.site/#/example/xlm) and use **Compare USDC payment**. The two examples read the recorded before and after balances. Use **View transaction** to inspect each hash. The live invoice pages above additionally depend on RPC availability and history.

## Artifact review

- **Working product.** Both public receipt pages loaded and linked to their corresponding transactions. The XLM payment spent 4,303.4176926 XLM under a 4,346.4518696 XLM cap. The USDC payment spent 500 USDC directly. Both delivered 500 USDC. The [browser rerun](README.md#browser) also verified expired quote handling and receipt hashes using test signers. Extension signing remains open.
- **Technical approach.** Demonstrate the authorization failure after the swap in the rollback test. Explain how the invoice binds the receiver and amount. Avoid novelty claims about swaps or invoices.
- **Market fit.** Target freelancers and vendors who reconcile a fixed invoice amount. No user research, adoption data or production liquidity claims are substantiated.
- **Code quality.** README, build instructions, linked transaction evidence, source, lockfiles and 11 tests in both native and Wasm modes are present. Testnet resets and event retention limit reproducibility. No independent audit.
- **Missing.** Confirmed team names and roles, proof of registration and confirmation of form-specific fields. No video or deck supplied. Verify whether either is required.
- **Category.** Payments with DeFi integration, subject to the options available in the submission form.

## Final actions in priority order

1. Include the [public repository](https://github.com/Ebub3G/Exval) and the live app link in the submission (2 minutes).
2. Confirm team details, eligibility, registration, submission route and required fields (10–15 minutes). [Rise In](https://www.risein.com/programs/stellar-hacks-full-orbit) confirms the broad Stellar scope. [Web3Voyager](https://web3voyager.com/event/stellar-hacks-full-orbit) is a secondary source for the rubric. The [DoraHacks listing](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/) could not be independently read. Treat that rubric as provisional.
3. Check physical passkeys in two browser profiles. Use XLM first and pay back the received USDC on a second invoice. Then check two funded, separate Stellar Testnet profiles with Varial. Give the payer the listed test USDC and XLM. Create two 1 USDC invoices, open their QR links on the payer device, sign one payment per asset, and compare both balance deltas, fee, cap and receipt hash (15–30 minutes). Never share seed phrases.
4. Use the script to record a short walkthrough if useful or required, then review the form and submit by the target date (20–40 minutes).

## Scope for 28 December

Recommend Payments if the form offers it. Lead with the two 500 USDC settlements and demonstrate the rejected final transfer. Hold split payments until the real-wallet check and submission are complete. Check the public links in a signed-out browser and save the submission confirmation. No organizer score or eligibility determination is available.
