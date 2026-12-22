<h1 align="center">AGON</h1>

<p align="center"><strong>Can your three trading rules beat a rival on the same prices?</strong></p>

<p align="center">
  <a href="https://play-agon.onrender.com/"><strong>Play AGON</strong></a> &nbsp; · &nbsp;
  <a href="https://www.youtube.com/watch?v=eJr82_1M880">Watch the demo (2:47)</a> &nbsp; · &nbsp;
  <a href="docs/GUIDE.md">Game guide</a> &nbsp; · &nbsp;
  <a href="docs/RELEASE.md">Devnet evidence</a>
</p>

[![Rune, a purple wolf, faces Viper, a lime-green snake, in the AGON arena](docs/arena.png)](https://play-agon.onrender.com/)

You and your rival each start with **1,000 points** split across BTC, ETH, SOL, XRP and DOGE. Every 15 market seconds, the first matching rule decides how to rebalance. The higher final balance wins, even if both sides lose points.

**Quick duel** plays 90 seconds of recorded prices in nine seconds. You can play without a wallet. All trades are simulated.

## Can you beat Fang by changing one rule?

On the opening MagicBlock recording, Momentum loses to Fang by **0.0770 points**. Change what happens when the five coins fall on average and you can take the lead at the last checkpoint.

| [First duel · Defend](https://play-agon.onrender.com/#return=R2-3C-0ARE-AA61-0B29J0D) | [Rematch · Fade](https://play-agon.onrender.com/#return=R2-3C-0AQS-AA61-1Y5W8E2) |
| :---: | :---: |
| ![Fang wins with 999.7363 points against Rune’s 999.6594](docs/before.png) | ![Rune wins with 999.7823 points against Fang’s 999.7363](docs/after.png) |
| Move 10% into cash | Put 30% in the weakest coin and 10% in the strongest |

1. [Open the Fang challenge](https://play-agon.onrender.com/#face=AGON1-AA61.120.Fang). Choose **Build strategy → Momentum → Play my rules**.
2. Select **Edit & retry**. In rule 3, keep **Coins fall on average** and change **Defend** to **Fade**.
3. Hit **Rematch**. Fang finishes on exactly the same score. Your edit adds **0.1229 points**.

The two replay links above recalculate the scores in your browser. Try the same edit on new prices to see how often it helps.

## Play with someone else

| What you want to do | Where to start |
| --- | --- |
| Let a friend play while you’re away | Save a version in **Strategy studio** and choose **Challenge**. The link shares your rules. Open the replay link your friend sends back to save it in your **Inbox**. |
| Keep your rules hidden from a rival | Choose **Private duel**. The AGON server sees both rule sets and scores seven recorded markets. The room expires after ten minutes or a server restart. |
| See how your strategy ranks | Open **Global rankings** for a local preview against published strategies across 121 recorded windows. Publishing makes the rules public and costs devnet SOL. |
| Test the next 90 seconds | Choose **Play live prices**. Keep the tab open while AGON reads MagicBlock prices and scores the round locally. |

## Solana and MagicBlock

The [V10 program on Solana devnet](https://explorer.solana.com/address/Eo1kHxpmJdswf9aMqUFqQWMB5oWTeGBt1fDfX2nZmRPV?cluster=devnet) stores published strategies and transferable titles. A title holder can change the crest that determines the daily course. The original creator and rules stay attached to the strategy.

MagicBlock supplies the opening recording and the live price feed. The [local settlement test](docs/RELEASE.md#pre-upgrade-rehearsal-and-reproduction) replayed recorded prices in LiteSVM and matched all 656 bytes of the result against an independent calculation.

**Live ranked settlement remains disabled.** The [outstanding checks](docs/RELEASE.md#public-proof-still-required) include two independent challengers playing the same strategy at least 24 hours apart. Private rooms use the AGON server, with no enclave protection.

## Run locally

Open [index.html](index.html) directly for recorded practice. To work on the game, use Node.js and npm from the repository root.

```sh
npm ci
node web/build.cjs --check
npm test
```

Edit the browser modules in [web/](web/) and run `node web/build.cjs` to refresh the single-file build.

[Player and developer guide](docs/GUIDE.md) · [Solana program](program/README.md) · [Market data and experiments](devnet/README.md) · [Release checks](docs/RELEASE.md)
