# AGON V9 release rehearsal · 17 December 2026

V9 finalized at slot 534089214 on the original program address.
[Upgrade transaction](https://explorer.solana.com/tx/5WRkheGcicaZ7UtNWD9W6XX8MxBfVW9CDwJLcqnzU3F5zHGTzKXg5SRmYJrkfthkri7Pdrxb4kHEsxWEJnffFMKR?cluster=devnet).
At finalized slot 534123329 the full 39,816 bytes matched, authority was unchanged and the upload buffer was closed. The mobile page now checks the complete executable before applying V8 storage-extension constraints.
It changes the strategy, title and match layouts. It cannot play or migrate a V8 account.
Keep the public app in practice mode until the new flow has live receipts.

## Reproduce from the repository root

1. Install the locked Node dependencies and Python packages in program/requirements.txt.
2. Run `python program/test_integration.py` for the compiled programs and loader. Use `npm run review` with CHROME pointing to Chromium for the browser suite.
3. Run `node deploy/preflight_v9.cjs` for unsigned devnet checks. This reads the program and simulates one extension. It sends no transaction.
4. To rebuild the local signing site, run `node deploy/pack.cjs H5EK5Kns1kQkjnCHj5R24xYYYdkPb2EVmM9vHbRFrMY1 ../AGON-Mobile-V9 --mobile --v9` with an empty destination. Never deploy test_only binaries.

The candidate is 39,816 bytes. SHA-256 is `d5a7941a50bd43278165bd8f949b9fa57436f916a73761a41f31ef9a2f739fa3`.
The tested loader flow extends storage from 10,208 to 40,928 bytes in three steps, creates one upload buffer, writes 45 chunks and separately requests final approval. The 50 transactions are a local count for an uninterrupted run. Extension rent stays in program storage. Buffer rent returns on successful upgrade. Reconnecting checks confirmed bytes. Never approve a different program or authority.

## What passed

The local duel issued a strategy and title, opened a unique match, requested a scoped draw and rejected a forged callback. A simulated VRF response fixed five feeds. A 30-second setup interval separates callback and scoring. The VM exercised the real AGON delegation and return code, including a prefunded scratch address. The test harness supplies DLP, Hydra and VRF stand-ins, ledger transitions and recorded prices. All 35 selected observations and both scores were checked. The restored account matched all 656 bytes. The browser test interrupted an upload after four writes and required separate final approval.

At devnet slot 534071016 the V8 bytes and authority matched. The VRF and delegation programs were executable, and the queue was owned by VRF. An unsigned extension simulation succeeded at slot 534071018. That simulation preceded the successful wallet upgrade.

## Remaining live test

- After signing, verify the final executable digest and authority again. Confirm the public program can issue and transfer a title with two consenting wallets, preserving the original creator.
- Have A publish and disconnect. Save the strategy address and bytes. Have B open a new match. Record the draw request, callback, delegation and validator. Verify the actual ER sponsor and cranker can create and execute the schedule in time.
- Keep the seven feed snapshots, decision log, settlement, cancellation and finalized return. Replay from the retained inputs. Show a void for missed checkpoints and ensure a retry cannot change the result.
- After at least 24 hours, C must challenge the same unchanged strategy without A signing. Check for concurrent writes. Include Explorer URLs for each operation. Confirm that the base program owns the restored state and the delegation record has disappeared.
- The browser still needs an end-to-end live wallet path. The unsigned V9 module supplies discovery, opening, scheduling checks and scored return verification. Do not claim public automation or cross-day results on local evidence.

## Player test and submission

Give five unfamiliar players the practice link without coaching. Ask each to start a duel and explain why one side finished ahead. Record elapsed seconds, unaided completion, explanation, voluntary rematch, rule edit, device and recovery issue. Mark an unanswered question as missing. Keep rankings off until the price sample is independently fixed and repeat the balance test on unseen weeks.

Demo opening for the current build — “When two traders compare screenshots, they usually traded at different times. AGON gives their rules the same prices and the same clock. Watch what happens at the first reversal.” Show the first differing action, edit one rule, replay and explain the score. Label historical data, simulated balances and local program output on screen. Add the offline live duel only after the receipts exist.

Check the [host announcement](https://luma.com/9psgd8hp) and [submission portal](https://build.magicblock.app/?stage=blitz#submit) again before submission. Confirm the exact cutoff and active form fields. Review the public repository, website, pitch, demo and actual MagicBlock transaction links in a signed-out browser.

## Release update

The [mobile signing site](https://agon-v9-sign.onrender.com/) serves the pinned V9 package. Its automatic deployments are disabled. The arena uses the finalized executable digest to gate strategy publication. It verifies both accounts after publication and allows a visitor to practice against the recorded rules. The browser test uses a disposable wallet and simulated RPC. It does not prove Phantom compatibility, live matchmaking or remote settlement.

Read-only ER snapshots from Europe at slot 1343287033 and Asia at slot 1353727678 showed the AGON and Hydra accounts as executable. Each of the eight feeds passed the identity, confidence and freshness checks against the clock in the same snapshot. Run `node devnet/readiness.cjs` and `AGON_REGION=as node devnet/readiness.cjs` to repeat. These observations do not establish continuous availability, executable version, scheduler execution or sub-second latency.
