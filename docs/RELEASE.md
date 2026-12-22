# AGON · 17 December 2026

[Play the practice build](https://play-agon.onrender.com) · [Devnet program](https://explorer.solana.com/address/Eo1kHxpmJdswf9aMqUFqQWMB5oWTeGBt1fDfX2nZmRPV?cluster=devnet) · [V9 upgrade receipt](https://explorer.solana.com/tx/5WRkheGcicaZ7UtNWD9W6XX8MxBfVW9CDwJLcqnzU3F5zHGTzKXg5SRmYJrkfthkri7Pdrxb4kHEsxWEJnffFMKR?cluster=devnet)

## Release decision

Ship the practice game. Keep live competitions disabled. V9 accepts 134-byte oracle accounts only. All eight feeds on each of Europe and Asia returned 144 bytes in this review. V10 recognizes the two observed layouts, checks the account discriminator and scale, and retains the exact feed key, owner, verification level, confidence, freshness and checkpoint checks. The additional trailing data is unused.

[V10 finalized at slot 534175724](https://explorer.solana.com/tx/31gxhSaknLfmWv149jsgXezYCMFdYTeL4xeN6Xkwue347Wq2J6gpDWGJWRKS2urAh8Nk7uM8UKhG8AmjEaHyX5eY?cluster=devnet). The executable matched the pinned 40,136 bytes. Do not present the prior V9 upgrade receipt as a match or a V10 deployment. V9 strategy and title accounts are compatible. V8 accounts remain incompatible.

## Pre-upgrade rehearsal and reproduction

1. Run `npm ci`, install the packages from program/requirements.txt and Python Playwright with Chromium. Run `npm run review` with CHROME pointing at the Chromium executable if needed.
2. Run `node devnet/readiness.cjs` and `AGON_REGION=as node devnet/readiness.cjs`. These validate a read, not the active contract version. The new decoder read all eight at EU slot 1344914347 and Asia slot 1355359119.
3. [Raw data](../devnet/basket-v10.json) contains seven Asia snapshots from slots 1355354345–1355363385, spaced 15 seconds apart. The first sampling attempt missed the expected second and was discarded. Keeping the connection warm produced a complete second run. Repeat with `AGON_REGION=as node devnet/capture-current.cjs /tmp/new-tape.json`. Verify before use. A capture alone does not prove scheduled execution.
4. LiteSVM used those observations, a simulated draw and local service substitutes. Both rulesets finished on 1,001.065431950 points. Independent replay matched all 656 bytes. The historical practice demo uses a different window. The local transfer test used two disposable signers with a simulated RPC. Real Phantom checks remain open.
5. Run `node deploy/preflight_v9.cjs --v10`. Slot 534141044 showed the 39,816-byte V9 executable and its authority. Slot 534141045 accepted an unsigned storage extension simulation. Neither step sends funds.

## Upgrade rehearsal

Rebuild with `cd program && python build.py --v10 && cmp agon_v10.so ../deploy/releases/agon-v10.so`. From the repo root, generate a separate mobile site with the command below. Use an empty directory and HTTPS.

```sh
node deploy/pack.cjs H5EK5Kns1kQkjnCHj5R24xYYYdkPb2EVmM9vHbRFrMY1 dist --mobile --v10
```

Expected SHA-256 is `1d8fbf24843873a66c30a84824a4ec4ac21a40b96d10a788be57fd49175d0a09` for 40,136 bytes. At the observed capacity the rehearsal took 48 transactions including a storage extension, buffer creation, 45 writes and separate final approval. The upgrade changes the executable at the existing address. Only the authority can approve. Verify finalized bytes, authority and closed upload buffer before starting. Never share wallet secrets.

## Read-only checks before a public run

Run `node devnet/ready.cjs STRATEGY TITLE as` or substitute `eu` for the region. Two optional trailing public addresses select the challenger and operator for balance checks. This verifies the base and regional programs, title, scheduler and feed layouts, then estimates the opening network fee and rent. It does not sign, reserve funds or verify cranker availability. The fee estimate excludes later operations and service charges. An unfunded test cannot prove that a transaction will succeed.

Global historical rankings and private relay duels are separate from the following live settlement criteria. Neither satisfies them.

## Public proof still required

The browser can publish and browse, transfer a title and replay the scores from a finalized match. It cannot run a live match yet. Select the gallery under Verification, publish from A, verify both accounts, record the address and disconnect. For a transfer, the holder prepares an offer, signs it and gives it to the recipient. In a separate wallet, paste it under the same title and review. Both signatures must arrive before expiry. Verify holder, unchanged creator and rules. The title controls a crest, not the underlying coins.

[Operator module](../program/live.cjs) is experimental. It needs confirmed Solana devnet and matching MagicBlock ER web3.js connections, a challenger signer, a separate funded ER operator signer, the strategy, title and validated region identity as PublicKeys, three encoded rules, a measured intervalSlots, feeLimit and budget, and a durable save(record) callback. It stores a signature before each send. Use a new, independent record per match and never publish secrets. The budget checks schedule arithmetic only. It does not cap actual fees. Confirm the live sponsor, scheduler interval, validator and cranker availability before authorizing any request. The client assumes a network cranker runs the registered task. A lost acknowledgement, missed sample, void or interrupted return requires inspection of the saved account and signature before retry. Automatic recovery of a delegated match is unverified.

B challenges with A offline. Preserve draw request and callback, delegation, Hydra executions, all oracle readings, cancellation and finalized return. Wait at least 24 hours from the first scoring start. C challenges the identical strategy. Run `node devnet/cross-day.cjs first.json second.json` with both retained records. It checks the opening signers, current finalized account bytes and replays both settlements. Separately inspect the actual delegation and scheduler receipts. The check cannot prove physical absence or that two wallets represent unique humans.
