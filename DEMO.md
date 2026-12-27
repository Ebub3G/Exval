# Exact Arrival · 90-second demo

Use the public app and the two existing payment records. Ari is a fictional freelancer in this illustration. These are real Stellar Testnet transactions. Keep the testnet label visible.

| Time | Show | Say |
| --- | --- | --- |
| 0–12s | The amount field at 500 | “Imagine Ari, a designer who invoices a client for 500 USDC. The client holds XLM. Who makes up the difference if the exchange rate moves?” |
| 12–27s | The receiver’s side of the invoice | “If the client chooses how much XLM to send, Ari can end up chasing a shortfall. The client also needs a hard limit on what leaves their wallet.” |
| 27–43s | Change the request, return to 500 and point to the expiry | “Ari chooses the amount to receive and when the request expires. After signing, Ari shares one link or QR code. The client can pay in USDC or review a capped XLM quote.” |
| 43–75s | Open the recorded XLM payment and its explorer transaction, then compare the direct payment | “The client approved up to 4,346.45 XLM. The swap used about 4,303.42, plus a separate network fee. Ari got exactly 500 test USDC. Now look at the direct payment. Same amount delivered. If the final transfer fails, the swap rolls back too.” |
| 75–90s | Show the rollback test and repository | “Our contract checks both balances before it marks the invoice paid. We tested denial of the last transfer, then retried with authorization. Next we need to validate the workflow with freelancers.” |

If RPC history expires, show the saved balance snapshots in [settlements.json](settlements.json) and identify them as recorded evidence. Never present a recording as a live signing session.
