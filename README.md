# AGON

[Play AGON](https://play-agon.onrender.com) · [Latest release and evidence](docs/RELEASE.md) · [Demo and user testing](docs/SUBMISSION.md)

**V10 is deployed on Solana devnet.** Play a recorded duel or use fresh prices with local scoring. Public unattended settlement remains unverified. [Review the evidence and remaining checks](docs/AUDIT.md).

![Practice arena](docs/AGON-start.png) ![Duel](docs/AGON-duel.png)

[V9 release rehearsal and outstanding live checks](docs/V9-RELEASE.md)

[Judge intelligence and release review](docs/JUDGE-INTELLIGENCE.md) · Run `npm run review` before each milestone.

**Your strategy plays on.** Build three rules, face a rival on the same market window, then change one decision and replay the result.

Open [index.html](index.html) locally or serve the project with `python -m http.server 8080`. No wallet or install is needed for practice. A 90-second market window plays in nine seconds. The match log stays in the browser.

## Global rankings and private duels

Open **Global rankings** to compare finalized public devnet strategies. The relay reads all program accounts at a common finalized slot, verifies strategy and title links, and computes the exact sum of 121 closing balances. Every recorded window starts at 1,000 points. The browser recomputes the returned scores and ranks, then shows the average. Equal totals share a rank. Publishing the same rules twice creates two entries, never two unique rule sets. Draft comparisons stay local. A verified score does not guarantee that a relay returned every entry.

**Review public entry** takes you to the existing publication controls. Joining requires a devnet wallet and makes your rules public. The historical benchmark is open to optimization on known data. Live market results are excluded. The board stops if more than 1,000 strategies are returned. A cached result can be up to two minutes old.

Open **Private duel** on the hosted site and share the invitation privately. The first person with the link who accepts takes the second seat. The server draws seven distinct recorded windows, scores both rule sets with the same integer engine and returns the winner and window numbers. It sees the submitted rules. The application retains the host’s combined balance in memory while waiting and drops it after scoring. Invitations and results expire after ten minutes or a server restart. Keep the host tab available to check the result. This mode has no wallet authentication, on-chain settlement or enclave protection. Never enter secrets. Anyone with the invitation can check the outcome.

Run `node --test tests/league.test.cjs` and `python tests/league.py` for room, browser and ranking checks. The new routes use the existing single-instance relay. Deploy it alongside the static site. Room state is deliberately ephemeral.

## Playing while a rival is away

1. Open **Strategy studio** under daily practice. Name a version and save it. **Challenge** shares the three public rules and the current recorded window. **Save card** downloads a PNG with the rule code.
2. Play the challenge on another device. The point changes by coin include all completed intervals. Turn on sound before a match for lead changes and the closing result.
3. Use **Share replay → Copy return link**. Send it back manually. Opening the link recalculates the result. Replies matching current or saved rules appear in **Inbox**. A shared name and practice receipt do not authenticate a player.
4. Choose **Find a rival → Follow** for public strategies. **Inbox → Refresh matches** checks up to five followed strategies, shows the latest ten completed matches per strategy and excludes mismatched results. New publications are followed automatically if space is available. No push notifications or background tracking.
5. Choose **Share holder course** on a gallery entry. Open **Check holder course** on the receiving device to verify the current title revision and crest. A transfer, crest change or new UTC day expires the link. Anyone may share the current course. Only its holder can change it.

The daily crown is the best winning score on this device for the UTC day. Versions and replies each keep the latest 30 entries in local browser storage. Clearing site data removes them. Practice is public and unranked. Run `python tests/club.py` and `python tests/gallery.py` for isolated browser checks with simulated wallet and devnet responses.

## December 22 update

Published rivals keep their crest, strategy address, creator and title through practice, match history and shared replays. Select **Find a rival**, then **Check match record** for a per-strategy view of finalized devnet accounts. The browser recalculates both balances and decisions before counting a result. Voids, pending accounts and rejected calculations are separate. A listing depends on the RPC provider's account enumeration. Distinct wallets do not establish distinct people. Title transfers do not rewrite the strategy's record.

New practice uses the integer portfolio engine and R2 codes. Historical Binance quotes are converted to eight decimal places before scoring. R1 imports retain the old simulation and draw threshold. A shared code can be constructed by anyone. Address links are references, not proof of authorship or settlement. Older clients do not support R2. For an opt-in test session, open **Match log → Optional playtest feedback**. Exports are local JSON. The session resets on reload. Observers still need to record whether a rematch was voluntary or prompted. No player results are inferred from browser automation.

Edit the club, arena, replay, scoring, market and wallet sources in `web/`. Run `node web/build.cjs` to update the single-file site and `node web/build.cjs --check` to check parity. The raw window, integer portfolio and verifier continue to come from `node devnet/embed.cjs`. Run `node --test tests/recovery.test.cjs` and `python tests/identity.py` for focused checks.

### Experimental operator recovery

Use `require('./program/live.cjs').runJournal(file, params)` with the connections and signer adapters described in [the release guide](docs/RELEASE.md). The journal supplies save and previous. Use a separate private local path outside the repository per match. Keep the same path and original participants, validator, rules, interval and budget on restart. A new path starts a different match. The local file lock excludes concurrent writers. After a hard crash verify that no operator is running before clearing a stale .lock. Protect the journal from modification. It stores public match inputs and receipts, never signer keys or signed transaction bytes.

The optional `runSupervised(file, params)` entry point holds the journal lock across up to three bounded retries for selected transport errors after a receipt has been saved. An unresolved signature still requires inspection. Each completed checkpoint retains raw candidates and an earliest-slot audit. The cross-day command rechecks those readings and exits unsuccessfully if any checkpoint lacks observations or contains different eligible prices. Older journals can still replay but cannot pass the new evidence check. An operator can miss observations. Even consistent reads do not establish canonical timing.

Use measured slots per second for intervalSlots. The operator projects the first tick from the rollup clock, retains up to 40 candidate reads per checkpoint and accepts only reads matching the five stored prices and required second. This prevents an observer from substituting a different result during replay. V10 still does not guarantee that the scheduler selected a unique eligible update within the second. Ranked live settlement stays disabled. Measure actual cadence, cranker availability, fees and public void return before relying on this path.

A confirmed receipt skips repeat signing. A finalized failure can be retried once. An uncertain broadcast stops for inspection. A missing independent recording cannot be reconstructed from the result as though independently observed. A failed scheduler or missing terminal state may still require operator intervention. The journal can resume after an interruption, submit expiry for a pending draw, return an observed scheduled void, and check the original returned account. End-to-end public operation and cross-day reuse remain unverified.

## Solana program

[Build and run the local SBF program](program/README.md). The compiled program accepts challenges against immutable strategies, validates checkpoints and stores simulated outcomes. It runs in LiteSVM. V10 superseded V9 on devnet at slot 534175724. Live delegation, VRF and scheduled execution remain open.

## What works

- Three preset rivals, one recorded MagicBlock opening window, 120 Binance windows and five simulated positions.
- Ordered rules, automatic rebalancing, visible actions and same-window rematches.
- Zero simulated trading costs. No deposits, payouts or real orders.

The opening practice duel uses seven snapshots of five recorded MagicBlock prices. The other historical candles come from [Binance public data](https://github.com/binance/binance-public-data). Rankings describe simulated outcomes only.

## Development

- [Build plan](docs/AGON-Plan.md) and [claims policy](docs/CLAIMS.md)
- [Strategy experiments](research/METHODS.md) and [market mix results](research/churn.txt)
- Run `python tests/test.py` with Python Playwright and Chromium installed.
- Run `python devnet/probe.py` for a read-only Solana and MagicBlock connectivity check.

The devnet gate remains open. A creator must disconnect, two different wallets must challenge the same stored strategy on separate days, and both outcomes must replay exactly. The fixed-basket deployment does not include minting, VRF or on-chain scheduling.

## Play against a friend’s rules

Select **Challenge**, copy the short code and send it to a friend who has the same build. The friend can paste the code in **Challenge → Load rival**. Echo will play the creator’s saved rule order. Changing a rule produces a new code. The original code still works when the creator closes the browser.

Strategy codes are public, copyable practice configurations. They do not authenticate the creator or send results automatically. Run `python tests/challenge.py` to check reuse in fresh browser sessions.

### Send back a duel

After the round, choose **Share replay → Copy**. Past rounds are available in **Match log → Replay**. Send the R2 code to the creator, who can paste it into **Challenge → Inspect replay** on another device. Tap a checkpoint to compare both returns and the rule that fired. **Face the challenger** puts their strategy opposite your current rules on the same historical window.

The code stores two rule orders, the window index and a checksum over the inputs and both score paths. The receiving browser reruns the practice engine. A mismatch stops the import. This catches copying errors and incompatible data. Anyone can generate a valid code, so imported replays never enter the local match record. This is a historical practice replay, separate from Solana settlement.

Run `python tests/return_replay.py` to test a draw, a decisive result, an altered code, all six checkpoints and a same-window rematch in fresh browser sessions.

## Devnet checks

`python devnet/check_feed.py` reads two SOL/USD samples on each of the EU and Asia MagicBlock devnet endpoints. It checks owner, account identity, layout, quote validity, advancing timestamps and a five-second local age bound. This diagnostic needs an accurate local clock. The five-second limit is a test setting, not a settlement policy. It never signs or sends transactions. See [MagicBlock's oracle guide](https://docs.magicblock.gg/pages/tools/oracle/introduction).

## Recorded devnet duels

Open **MagicBlock devnet · Inspect recorded duels** below the arena and move the checkpoint slider. The capture tool samples five MagicBlock USD accounts and evaluates two signed strategies off-chain. These records are separate from practice mode. Duel 3 also shows the [local settlement check](program/README.md#verify-the-full-local-settlement). Its 35 raw feed readings were replayed in LiteSVM and the resulting account was compared against a separate JavaScript calculation.

See [the experiment guide](devnet/README.md) for reproduction and trust limits. Run `npm ci`, `npm test`, then `python devnet/crosscheck.py devnet/evidence/*.json`. To inspect archived signatures install solders 0.29.0 and run `python devnet/svm.py devnet/evidence/*.json`. The first two samples contain normalized quotes. The third uses raw account data from the same day. The cross-day devnet test is outstanding.

### Compare three simulated draws

Under **MagicBlock devnet · Inspect recorded duels**, choose **Basket A**, **B** or **C**. These use the same strategy pair and the same 90 seconds of recorded MagicBlock Asia prices. Each example selects five of eight eligible feeds using a fixed local input. The viewer labels these separately from the signed duel captures. None used a live VRF callback. See the [basket experiment](program/README.md#five-of-eight-basket-experiment) for test conditions and reproduction.

## Devnet signing package

After building the program, run `python deploy/test_loader.py` to exercise the loader with a disposable LiteSVM payer. Build a wallet-specific local package with `node deploy/pack.cjs PUBLIC_ADDRESS ../AGON-Devnet`. See [desktop and mobile signing instructions](deploy/README.md). Never pass a private key. The generated folder contains the public wallet address and should stay outside the repository.

## Sign a practice invitation

Open Challenge in Phantom and select Sign an invitation. Review the three public rules before signing. The link contains the rule code, public key and signature in the URL fragment. Compare the displayed wallet address to the sender you expect. An invitation is reusable and can be forwarded. It proves approval of these rules only. There is no control over copies, asset transfer, exclusive authorship, timestamp or verified win. Short codes stay unsigned.

Run `node devnet/embed.cjs` to refresh embedded data and the local Ed25519 verifier. The opening practice window reuses the integer scorer in devnet/verify.cjs. The verifier bundles @noble/curves with esbuild. Licenses ship in the page. A signed link needs a compatible version of this page.

## Local title replay

Open **Who controls a strategy?** below the arena. Step through the transfers, compare creator and holder, then choose **Face these rules in practice**. This example replays a [separate LiteSVM build](program/README.md#transferable-strategy-title-experiment). No wallet action occurs in the viewer. Signed invitation links do not issue titles.

## Local MagicBlock scheduling rehearsal

Run `python program/test_integration.py` after installing [the program dependencies](program/README.md). The [scheduled title experiment](program/README.md#scheduled-title-integration-in-litesvm) combines the ownership program, Hydra instruction format and recorded MagicBlock prices in LiteSVM. It uses a local trigger simulator. Public delegation and automation remain unverified.

## Check the deployed opening

[Fixed-basket devnet deployment](https://explorer.solana.com/tx/twKAdB2J755ezaDWaH2m7mm6pXfPhDumCMiqTa3s3ekDamzCt6y6JR3wqhJCYt7Lf8pwA3XQm8tDMjK1Bh94wzN?cluster=devnet)

Run `node devnet/preview.cjs` and visit http://127.0.0.1:8744. Choose **Test these rules on Solana devnet** below the rule editor. The local server submits an unsigned simulation of publication, temporary challenger funding and match opening. It checks the returned account owners, links, rules and initial state. The deployment wallet is a public fee-payer placeholder. No signature is requested. Simulated accounts disappear immediately. This does not demonstrate independent signers or cross-day reuse.

Run `node devnet/duel_probe.cjs` for a command-line check or `python tests/devnet_preview.py` for the browser test. Both require public devnet RPC access.

## Devnet strategy gallery

Use **Strategy gallery** to browse public strategies or review three rules for publication. The gallery checks the finalized program binary before wallet access. Publishing creates one strategy and one title with devnet SOL. A loaded strategy plays in recorded practice mode. Open a title to prepare or review a transfer. Two signatures are required. Check a returned match by its devnet address. The browser still runs practice duels only.

The [release checklist](docs/V9-RELEASE.md) separates the local tests, hosted mobile upgrade and evidence still required from devnet. The browser loads the pinned Solana library only when opening the gallery and verifies its integrity.

### Devnet availability

The [read-only gallery](https://agon-gallery.onrender.com/gallery) verifies the program and paired accounts at finalized commitment. It combines concurrent reads, refreshes on demand after 15 seconds, and stops serving snapshots older than two minutes. The free Render service may take time to wake. If unavailable, the browser queries devnet directly. The relay accepts no transactions or RPC arguments. Its optional server-only AGON_DEVNET_RPC setting can point to a dedicated Solana devnet endpoint. The default is public Solana devnet.

Wallet actions check the finalized executable against pinned V9 and V10 builds. Browser requests use Solana and Tatum with per-route genesis checks, cooldowns and bounded read retries. Some public providers restrict account enumeration. Only rent quotes and listing reads are cached. A pending publication stores public receipt identifiers and expiry in local storage, never signed bytes or keys. Use Check publication on the same browser to verify the original signature and account pair without signing again. If storage is unavailable, keep the tab open and save the Explorer link.
