# Experiment B • 16 December 2026

**Partial.** The creator signed once. A second recorder process used the unchanged signed rule message without the creator key. Both challengers used ephemeral test keys. Samples came from MagicBlock EU devnet. The application cannot yet settle autonomously on Solana.

## Execution history

The first attempt missed checkpoint 2. A shorter connection timeout and retry failed at checkpoint 4. A parallel connection experiment failed during initial sampling. All three attempts were discarded without substituting historical prices. The recorder now warms one persistent connection and uses read-only slot requests between checkpoints. Separate, successful captures are preserved in evidence. Capture files include public keys and signatures only.

An initial airdrop request returned HTTP 410. A funded devnet wallet was subsequently identified. RPC rate limits interrupted preparation and the user paused deployment. No public settlement has been verified.

## Local scheduling rehearsal

The compiled program runs in LiteSVM. A [bounded checkpoint driver](../program/README.md#bounded-checkpoint-driver) handles retries with both players disconnected. A dropped send recovered at 31 seconds. An overlapping match missed its 45-second checkpoint and went void at 60 seconds. The completed account matched all 584 independently reconstructed bytes. The inputs came from a recording and a simulated clock. These outcomes do not establish ER scheduling or cross-day public execution.

## Outstanding proof

1. Bind signed rule versions, match ID, challenge nonce and a frozen eligible feed list to program state before VRF selection.
2. Enforce sample boundaries, verified owners, price age, replay safety and timeout recovery in delegated program state.
3. Exercise MagicBlock scheduled execution with the creator and challenger clients closed. Confirm each update is applied only once and a failed checkpoint can be voided.
4. Commit the final result to Solana and replay the recorded quotes independently against that result.
5. Confirm another challenger can reuse the same published account on a later day without the creator signing. Record program IDs, explorer links and failure traces.

## Basket capture

A read-only check returned accounts for BTC, ETH, SOL, XRP, DOGE, SUI, ADA and AVAX on the EU and Asia endpoints. The first Asia recording reached checkpoint three six seconds late and was discarded. A new recording on a persistent connection collected seven rows at offsets of 0, 15, 30, 45, 61, 75 and 90 seconds. The raw account fields are in basket.json, covering slots 1347065177 through 1347074179.

The three predefined local examples all favored the defender on this window. They share one price path and are not independent observations. The capture checks data access and replay. No random request, delegated match or chain settlement occurred.

## Recurring instruction rehearsal

The [separate pulse build](../program/README.md#recurring-checkpoint-experiment) advances a local match with repeated copies of one instruction. The v1 wallet binary remains unchanged. Local settlement survived a one-second delay when the original quote remained available. A replacement quote forced a void. Live scheduling remains open because this test supplies both the clock and recorded accounts. Measure simultaneous feed availability and bind an unambiguous sample before claiming timing fairness on a live rollup.
