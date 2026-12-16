# AGON

**Your strategy plays on.** Build three rules, face a rival on the same market window, then change one decision and replay the result.

Open [index.html](index.html) locally or serve the project with `python -m http.server 8080`. No wallet or install is needed for practice. A 90-second market window plays in nine seconds. The match log stays in the browser.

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
