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

## 17 December 2026 · Timing sensitivity

The [archived probe](schedule-samples.json) started at 05:44:59 UTC. Two read-only sessions requested five feeds at seven checkpoints over 90 seconds. Each session attempted three calls per checkpoint at offsets of 150, 650 and 1,250 milliseconds from the due second. These are request targets, not guaranteed execution times. The fixture stores actual client timestamps, RPC slots and account bytes. To collect a new file with Python requests installed, run `python devnet/probe_schedule.py NEW_FILE.json`. No wallet is used.

| Region | Defender margin at 150 ms (bp) | At 650 ms (bp) | At 1,250 ms |
| --- | ---: | ---: | --- |
| Asia | +0.20298743 | −0.09645546 | No eligible path |
| Europe | −0.20274548 | +0.18569490 | No eligible path |

The two early paths passed the second-level timestamp check at all seven checkpoints in each region. Every checkpoint differed in at least one price. The JavaScript scorer and the compiled pulse program agreed on all four final balances per region. Rules were fixed at [7,12,1] versus [21,8,1]. This single matched window shows sensitivity to timing. It cannot estimate how often winners change.

An exact 1,500-slot interval rejected substitute observations but also voided both recorded paths at the first 15-second checkpoint. Asia's first observation was one slot late. Europe's first was ten slots early and the next was already late. Idealized exact-slot controls settled. The sparse client sample cannot establish what an on-rollup cranker could observe in every slot.

**Decision:** Keep both timing variants experimental. Before ranked play, establish a single independently verifiable observation per checkpoint, available to retries without caller selection. Test a retained, authenticated feed update or a canonical rollup snapshot under actual scheduling delays. Never substitute the next price. Public deployment remains paused.

### Retained observations, offline experiment

Run `node devnet/receipts.cjs` to replay the original recordings. The two fixed strategies use the same five prices at each checkpoint. The verifier pins a match ID, start, region, recorder key, rules, feeds and schedule. Only the 150 ms probe qualifies. It must leave between 150 and 250 ms after the scheduled second starts and return within that second. Each feed must carry that second's timestamp. There are no replacement reads. A missing checkpoint voids the experimental round.

The recorder signs raw account reports with an ephemeral Ed25519 key after capture. Within the same directory a second conflicting write fails. Replay verifies all seven receipts and increasing slots without calling an RPC. Each run generates a fresh key so compare balances, not receipt hashes across runs. The original recording yields a defender win in Asia and a challenger win in Europe. Selecting the region after the match could change the result.

This tests retry consistency under one trusted recorder. The recorder can lie about timing or sign conflicting histories elsewhere. Local files can be deleted. The current Solana program neither consumes these signatures nor enforces a unique observation. Keep ranked play disabled until an authenticated source or canonical rollup record binds the observation independently of the recorder and settlement caller.

The follow-up read-only run on 17 December 2026 used the schedule above. Run `node devnet/receipts.cjs devnet/receipt-samples.json` and `node devnet/availability.cjs devnet/receipt-samples.json`. All 14 scheduled reads qualified across two regions. The 650 ms alternatives differed at all 14 checkpoints but the challenger won both paths in both regions this time. Two recorded windows cannot establish a reliability rate.

### 17 December · public fixed-basket v1

The V8 repair finalized at slot 534047838. Unsigned RPC simulation accepted publication and a distinct challenger at 534050783. Self-challenge returned custom error 12 at 534050911. The local mobile preview independently validated edited rules at 534050961.

The five base-layer price accounts were delegation-program owned at slot 534050969. Appending the first checkpoint to the simulation failed at instruction 5 with custom error 16 (invalid oracle account). Reproduce using `node -e "require('./devnet/duel_probe.cjs').probe([7,12,1],[21,8,1],{tick:true}).then(console.log)"`. Preserve the owner check. Keep actual match creation disabled until execution on the appropriate rollup and return of the match are demonstrated.
