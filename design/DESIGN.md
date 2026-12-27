# Exact Arrival design brief

**Audience.** Global English-speaking freelancers, their clients and Full Orbit judges. The receiver should remember one thing. A 500 USDC invoice delivers 500 USDC, or settlement fails.

**Direction.** Standard review of an existing brand. R3 Expressive gives the ink landscape and editorial typography enough room to tell the story. I3 interactive lets the visitor edit a real amount, inspect two verified examples without a wallet, or complete a signed invoice. Keep Vite, native controls, Manrope, Plex, the vermilion plane and the existing mountain print. No photography. The paper plane crossing the landscape already illustrates sending a request over distance.

**Tasks.** A freelancer needs a precise, expiring request. A client needs to compare spend with the amount delivered before signing. A judge needs to verify a transaction with no account setup. These tasks come from the product brief and existing flows. No customer interviews or adoption claims.

**Constraints and checks.** Stellar Testnet, fixed routes, seven decimal places, live RPC dependency, browser wallet. Check keyboard access, contrast, no sideways scroll at 320 px, oversized amounts, expiry, retry states, accurate links and both payment paths. Preserve focus when editing. Never exchange a recorded example for a live status.

**Open questions.** The project owner should verify wallet signing on a second device and confirm event requirements before 28 December. No new business policies proposed.

## Direction and references

Anchor type: illustration. Frame the form with the existing lake, the sun and two banks. Set one editorial line above it in a serif with italic emphasis on the promise. Use one central column so both riverbanks and the sun remain visible. On a phone the waterline sits below the actions. Warm paper, navy ink and orange-red primary actions echo the print. The oversized figure on receipts answers the same question as the amount input. Keep the application’s compact sans-serif controls. Avoid decorative animation and any simulated payment.

Market language: light;low;grotesk;medium;soft;product;centered;none;solid
Design language: light;low;serif;medium;soft;illustration;centered;none;solid
Departs on: serif editorial headline and an illustrated landscape to express distance between client and receiver. The market line is a qualitative estimate. Automated profiling could not load the three reference sites. An R2 alternative would retain the previous compact headline inside the form and put the reference transactions in the lookup view. That hides the proof from visitors with no ID.

- [Wise](https://wise.com/). Taken: name the amount the recipient receives separately from the cost.
- [Stripe Invoicing](https://stripe.com/invoicing). Taken: one customer-facing payment link and explicit completion state.
- [Soroswap](https://app.soroswap.finance/). Taken: show the trade and the spending limit together.
- [Hokusai’s Fuji prints](https://www.metmuseum.org/art/collection/search/45434). Taken: frame an opening between blue foreground shapes.
- [International postal addressing](https://www.upu.int/en/Postal-Solutions/Programmes-Services/Addressing-Solutions). Taken: separate the recipient identifier from the instructions and keep it legible.

## Review of the published design

The amount drives the headline. Editing 500 to 125 at 375 px showed both instances of 125 above the field. At 320 px the navigation gets a second line. The form and evidence fit without horizontal scrolling. The 1280 px headline measures 55 px. The automatic visual profile classified the CSS landscape as no image, so the illustration classification above is based on the screenshots.

The No Slop Design source lint graded the frontend A. White on the action color measured 5.28:1, secondary text on paper 5.75:1 and the italic emphasis on the sky 5.59:1. The token source is [arrival.json](../tokens/arrival.json). Regenerate with the skill’s `build_tokens.py tokens/arrival.json --format css --out web` and append `--check` to verify.

### Studio self-review, 26/30

- Idea 5/5. The entered amount appears on both sides of the promise and the recorded balance change proves it.
- Memorability 4/5. The vermilion plane and sun bookend a single request, though the plane is small on phones.
- Imagery and craft 4/5. The banks frame the form on desktop and the sun remains visible below it on phones, sometimes below the fold.
- Type and rhythm 4/5. The serif headline leads into compact sans-serif fields and aligned amounts, with less room for long values on small devices.
- Completeness 5/5. Both recorded payments identify their source and show actual costs, separate fees and links to the ledger.
- Interaction 4/5. Expired quotes require review and refreshed receipts preserve the transaction link while the event remains available. Physical wallet handoff remains unverified.

The scoring is an internal critique. There were no prior scored pages on the comparison board.
