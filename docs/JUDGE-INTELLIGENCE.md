# AGON | Solana Blitz v11 judge intelligence

Reviewed 17 December 2026. Use this file before choosing the next feature, after each milestone and before submission. The decision is whether a stranger can verify AGON's central claim in one sitting.

## Public record

| Source | What it establishes | How it affects this build |
| --- | --- | --- |
| [MagicBlock event announcement](https://luma.com/9psgd8hp) | MagicBlock Team hosts. The theme connects play to real ownership. The host invites builders to use any part of its stack. Wizardio's Choice is a prize label. | Show the player's decision, the resulting rights and the sponsor operation separately. A checklist of plugins earns no assumed points. |
| [MagicBlock submission portal](https://build.magicblock.app/?stage=blitz#submit) | The form lists website, accessible repo, pitch/demo and Explorer proof. Optional address checks include delegations, VRF requests and private payment activity. | Link to an actual operation from a match. A buffer creation receipt proves only that the upload began. Check the active form again before submission. |
| [v10 results thread](https://x.com/magicblock/status/2128127068764504276) and the event announcement | The organizer cites PNL Royale, Mid-Rip and ripStokx. | A reviewer can describe the action in one sentence. Apply that standard to AGON. Past selections are weak evidence of future preferences. |
| [Local claim boundaries](CLAIMS.md) and [timing experiments](../devnet/STATUS.md) | The same second can produce opposing outcomes. Signature checks and replay have narrower meanings than settlement. | Show the price source before play. Keep public ranking and ownership claims closed until the associated evidence exists. |

No named v11 voting panel or official numerical weights were verified from these sources. Treat the roles below as internal tests. Do not infer judging authority from attendance, employment or an award name. Retire the previous informal 58/100 as a decision metric. A high design score cannot clear missing ownership evidence.

## Reviewer instructions

Open the public build on a clean phone-sized screen. For the first 30 seconds ignore the README. Record the first action, hesitation, and claim you understood. Then review one row in isolation before reading the others. Quote visible labels or link to a receipt, flag the strongest counterexample and identify the smallest change that would change your verdict. Mark each result demonstrated, partial, absent or untested. A recorded example only demonstrates replay.

| Review role | Question to try to disprove | Current finding | Evidence that changes the verdict |
| --- | --- | --- | --- |
| Protocol engineer | What breaks if MagicBlock disappears? | Partial. Opening practice reads 35 archived MagicBlock prices. A saved copy still works offline. | A public match receipt ties a real MagicBlock operation to an outcome. Show the failure path when the required update is missing. |
| Ownership reviewer | Can I exercise a right another wallet cannot? | Local authorization demonstrated in the separate title build. The holder can change the crest and transfer control. Public ownership remains untested. | Identify the asset and its holder. Demonstrate an authorized action, reject a second wallet and preserve the creator record across transfer if supported. Never imply ownership of the five coins. |
| Game designer | Why change one rule after losing? | Partial. The result names the first different action. It need not be the reason for the loss. | Observe five new players. Count voluntary edits, completed rematches and unsolicited challenges separately. Record exact counts and failed attempts. |
| Mobile reviewer | Can I start without instructions? | Layout demonstrated at 360 × 780. Human comprehension untested. | Time unaided first play on real phones. Ask players to identify historical prices and simulated balances before revealing the answer. Test rejection and cancellation in Phantom. |
| Security reviewer | Can a caller choose a later price, forge attribution or replay a different result? | Altered invitations fail offline. A trusted recorder can still equivocate. | Reject disputed or missing checkpoints on the deployed path. Recompute both scores from pinned receipts and include a failed attempt. |
| Originality reviewer | What can I do after the creator leaves? | Two isolated sessions can play one signed challenge link. Public autonomous competition remains unproven. | Wallet A disconnects. B and C settle against the same unchanged strategy on different days. Replay both results and link the transactions. |

## Repeatable release review

1. Run `npm ci`, install Python Playwright, Chromium and solders per the program guide, then run `npm run review`. Set CHROME to an existing Chromium binary if needed. Rebuild embedded data with `node devnet/embed.cjs` and inspect the diff. Record the commit and report failures even if later tests pass.
2. In a clean session play the preset. Open the recorded source, identify the formula and compare both sides with Duel 3. Edit a rule, replay, then open the shared replay elsewhere. A different first action is an observation, never proof of causation.
3. With a test wallet choose Challenge and sign the public invitation. Reject unexpected transaction prompts. Close the creator session. In another browser check the full signer against a known address. Alter one character of the signature and confirm the signed badge disappears. Never interpret the sender as an exclusive owner.
4. Re-check the event page, submission form and official announcements. For each newly confirmed judge record the role announcement, dated public work or statement, a relevant hypothesis, conflicting evidence and confidence. Keep unknown preferences unknown. Review the evidence as a professional role without impersonating anyone.
5. Log the biggest unsupported claim first. Decide to ship practice, hold a claim or block a release. Re-run failed checks after the fix. Record what remains manual. No aggregated percentage or projected probability of winning.

## Review log

| Date and scope | Evidence | Decision |
| --- | --- | --- |
| 17 Dec · practice | Start button ends at 499 px on a 780 px screen. Both original portfolios match at six intervals. Two fresh browser contexts accept a disposable wallet's invitation after the creator closes. An altered ruleset fails verification. | Ship practice. Hold asset ownership, real Phantom compatibility, live integration, cross-day settlement and ranked fairness claims. |
| 17 Dec · local title build | Three wallets, two consensual transfers, stale revision and former holder rejected. Two challenger accounts replay to 584 bytes each. The second uses a clock shift and repeated prices. | Local control demonstrated. Hold public ownership and cross-day claims. |
| 17 Dec · scheduled title integration | The compiled program checked the crank and rejected direct calls. Two local duels shared one title. One settled and one went void. The scheduler and delegation responses were simulated. | Allow local integration claims only. Public delegation, price uniqueness and ER execution remain open. |

Run the [title VM test](../program/README.md#transferable-strategy-title-experiment) separately to exercise authorization. The automated browser review displays saved states.

Next priority when deployment resumes is a public two-wallet authorization test and a publicly inspectable MagicBlock operation in the same duel. No real deposits, prizes or automatic deployment are part of this review.

### 17 December · recovery and draw update

Devnet simulation accepted the fixed-basket v3 repair. No deployment receipt exists for this simulation. In LiteSVM a scoped PDA callback selected five feeds, and scheduled execution matched all 35 readings and both scores. The test double supplied the entropy. Keep live randomness, delegation and on-chain completion claims closed until a public match has linked receipts.
