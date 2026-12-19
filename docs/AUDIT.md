# AGON release evidence

The first audience is friends in trading clubs who want to compare rules on the same price path. A result describes one round. It says little about trading skill, future returns or real execution after fees.

## What a reviewer can reproduce

- Check the [V10 deployment](RELEASE.md) with `node deploy/preflight_v9.cjs --v10`. Both regional mirrors matched during inspection. At finalized slot 534201115 the gallery returned zero strategies.
- Run `node devnet/probe-v10.cjs`. The [unsigned simulation](../devnet/v10-simulation.json) reached the draw request and stopped awaiting the callback. The request used 19,225 compute units in a 909-byte packet. The 292 ms measurement covers one simulation RPC call. No account or receipt persisted. Publication rent was 0.0010506 devnet SOL and match rent was 0.0020188. Fees, scheduling and ongoing infrastructure costs remain unmeasured.
- Run `node devnet/forward.cjs devnet/forward-sample.json` or pass a downloaded price file. The sample covers seconds 0, 15, 30, 45, 63, 75 and 90. The two simulated balances ended at 1000.326187222 and 1000.269528894. Replaying checks the recorded inputs and math. It cannot authenticate their origin. This unranked mode uses a fixed basket and tolerates three seconds of timing drift. Invalid readings void the attempt.
- Run `npm run review` with the dependencies in [RELEASE.md](RELEASE.md). The three preset pairs made different moves in all 121 recorded windows. Their respective win splits were 63–58, 62–59 and 56–65. Historical replay permits hindsight. Zero trading costs simplify game scoring. Neither variety nor skill follows from these splits alone.
- Run `node tests/load.cjs`. A burst of 50 local gallery reads shared one synthetic upstream request. One run gave 80 ms p95 and 0.446 ms p95 across 1,000 sequential local verifications. These measure local reads and replay only. Measure simultaneous public duels, missed callbacks, transaction costs and settlement latency separately.
- Set CHROME to Chromium and AXE_PATH to axe-core 4.14.1 axe.min.js. Run `python tests/accessibility.py`. Four screens at 360 px with reduced motion returned no violations for the selected tags. Keyboard automation reached a practice result in under ten seconds. Real mobile signing, screen readers and unaided completion still need observation.

## What would justify a competitive release?

Practice works without a chain. Solana lets another client verify the original rules, title holder and transfer consent. The holder controls a crest whose daily course mapping lives in the UI. Anyone can copy public rules. A transfer conveys neither authorship nor exclusive use. Test whether players care enough to transfer a title.

The stronger claim is that a stranger can challenge the same strategy after its creator leaves. MagicBlock should draw the basket after rules lock, execute scheduled readings on the delegated account and return a result anyone can check. Until the following receipts exist, demonstrate local scoring and label the infrastructure rehearsal separately.

1. Publish with wallet A, record the strategy address and disconnect. With independent B, save the request, callback, delegation, scheduled readings, cancellation and finalized settlement. Replay both scores. Repeat with C on a later UTC date against unchanged rules.
2. Exercise delayed reads, callback expiry, interrupted settlement and retries. Confirm only one terminal result per match. Reject invalid owners, altered transfer packets, forged scores and unauthorized title changes. Keep the original address when uncertain. Check publication before signing again. Cached preflight reduces public RPC load but transaction submission can still be throttled.
3. Observe five unrelated players on real devices without instructions. Record first action, time to result, confusion about mode, ability to explain one move and voluntary rematch. Check later returns separately. The daily opponent, course and device history offer reasons to return. Demand remains unknown. Test paid club events against measured operating costs before assuming sustainability.
4. Reconcile the public build, [submission](SUBMISSION.md), Explorer links and demo. Use [documented criteria](JUDGE-INTELLIGENCE.md) and leave panel names and weights unconfirmed. A complete competitor has the stronger execution case until the cross-day match is independently verifiable.
