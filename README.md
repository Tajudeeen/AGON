# AGON

**Your strategy plays on.** Build three rules, face a rival on the same market window, then change one decision and replay the result.

Open [index.html](index.html) locally or serve the project with `python -m http.server 8080`. No wallet or install is needed for practice. A 90-second market window plays in nine seconds. The match log stays in the browser.

## Solana program

[Build and run the local SBF program](program/README.md). The compiled program accepts challenges against immutable strategies, validates checkpoints and stores simulated outcomes. It runs in LiteSVM. Public devnet deployment, delegation, VRF and scheduled execution remain open.

## What works

- Three preset rivals, 120 historical windows and five simulated positions.
- Ordered rules, automatic rebalancing, visible actions and same-window rematches.
- Zero simulated trading costs. No deposits, payouts or real orders.

The historical candles come from [Binance public data](https://github.com/binance/binance-public-data). Rankings describe simulated outcomes only.

## Development

- [Build plan](docs/AGON-Plan.md) and [claims policy](docs/CLAIMS.md)
- [Strategy experiments](research/METHODS.md) and [market mix results](research/churn.txt)
- Run `python tests/test.py` with Python Playwright and Chromium installed.
- Run `python devnet/probe.py` for a read-only Solana and MagicBlock connectivity check.

The devnet gate remains open. A creator must disconnect, two different wallets must challenge the same stored strategy on separate days, and both outcomes must replay exactly. There is no deployed AGON program, mint, VRF draw or on-chain scheduler yet.

## Play against a friend’s rules

Select **Challenge**, copy the short code and send it to a friend who has the same build. The friend can paste the code in **Challenge → Load rival**. Echo will play the creator’s saved rule order. Changing a rule produces a new code. The original code still works when the creator closes the browser.

Codes are public, copyable practice configurations. They do not authenticate the creator, prevent replay or send results back to the creator. Run `python tests/challenge.py` to check reuse in fresh browser sessions.

## Devnet checks

`python devnet/check_feed.py` reads two SOL/USD samples on each of the EU and Asia MagicBlock devnet endpoints. It checks owner, account identity, layout, quote validity, advancing timestamps and a five-second local age bound. This diagnostic needs an accurate local clock. The five-second limit is a test setting, not a settlement policy. It never signs or sends transactions. See [MagicBlock's oracle guide](https://docs.magicblock.gg/pages/tools/oracle/introduction).

## Recorded devnet duels

Open **MagicBlock devnet · Inspect recorded duels** below the arena and move the checkpoint slider. The capture tool samples five MagicBlock USD accounts and evaluates two signed strategies off-chain. These records are separate from practice mode. The local Solana VM checks signatures only.

See [the experiment guide](devnet/README.md) for reproduction and trust limits. Run `npm ci`, `npm test`, then `python devnet/crosscheck.py devnet/evidence/*.json`. To inspect archived signatures install solders 0.29.0 and run `python devnet/svm.py devnet/evidence/*.json`. The two bundled samples cover one day. The cross-day devnet test is outstanding.

## Devnet signing package

After building the program, run `python deploy/test_loader.py` to exercise the loader with a disposable LiteSVM payer. Build a wallet-specific local package with `node deploy/pack.cjs PUBLIC_ADDRESS ../AGON-Devnet`. See [signing instructions](deploy/README.md). Never pass a private key. The generated folder contains the public wallet address and should stay outside the repository.
