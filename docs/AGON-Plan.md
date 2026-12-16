# AGON
## 01 / The playable idea
Create a three-rule strategy, leave it available for challenges and see how it performs when you are away. A player can inspect the rules behind a loss, change one decision and try again.

### Who plays first
Start with two people in a crypto trading community who disagree about what to do when a market leader reverses. They usually compare different trades or screenshots. Give them identical prices, a shared clock and a replay they can both inspect. Demand for repeat challenges is still a hypothesis.

### The first screen
Open directly on a duel. A violet wolf faces a citrus-coloured rival across a split arena. Each side shows an ordered rule set. The player edits their side and starts a match without a wallet. A race chart and decision log replace the portraits during play. The final screen explains the difference in basis points.

### What the prototype proves
The browser build replays historical spot prices with simulated balances. It can share a versioned practice code, save a local strategy and compare different rules on the same tape. Historical rematches are practice only. A shared offline file does not establish global discovery, ownership or autonomous on-chain execution.

### What stays out
No real deposits, prizes, tokenized stocks, yield, marketplace, custom code, discretionary intervention or paid ranking. Do not promise investment performance. The eventual collectible represents the game strategy and its provenance. It confers no rights to the underlying market assets.

## 02 / Evidence and game balance
The original test used 5,754 non-overlapping 90-second windows on six dates, one day per month from January through June 2025. All tests used BTC, ETH, SOL, XRP and DOGE spot prices against USDT. The 15,625 ordered lists reduced to 5,221 distinct decision tables.

### What moved the leaderboard
At zero cost and immediate fills, 6 of the initial top 50 stayed in the later top 50. Matching only the early trend mix left 6. Reweighting the later windows to match the early mix of trend, absolute movement and direction raised that count to 18. With a one-second fill delay the corresponding counts were 5, 5 and 14.
The 44 displaced rules averaged 54.47% of available points initially and 54.04% later. Reweighting all 18 market groups brought their later average to 54.49%. Market mix matters. Rank cutoffs exaggerate small differences.

### Can a counter work again?
The early leader used rules 7, 12, 1. Its strongest direct counter selected on early data used 21, 8, 1. That counter earned 57.35%, 57.66% and 57.25% of points against the leader on April 1, May 1 and June 1. Draws earn half a point. This is one reproducible matchup, not evidence that players discovered it.

### Provisional decision
Use zero cost for simplicity and label it. A one-basis-point turnover charge left holding almost level with the leading rule. Neither high nor low retention proves good gameplay. Before ranking, repeat on fresh weeks, rotating baskets and realistic feed delays. Test how often an intentional edit helps on unseen windows.

## 03 / Match contract
### Commit
A published strategy fixes the creator, version and ordered rules. Reject repeated conditions, invalid actions and unreachable branches. The challenger inspects the defender, locks a separate configuration and accepts the same constraints. This is an open challenge with a known defender.

### Run
Start with five equal positions worth 1,000 simulated units in total. Observe six 15-second price intervals. At seconds 15, 30, 45, 60 and 75, apply the first matching rule. Otherwise hold. At 90 seconds value positions without another trade. Local replay compresses the clock and uses a fixed basket. Live mode requires verifiable random selection from a larger supported universe after both commitments.
Conditions cover acceleration, reversal, a declining basket, a spread above five basis points and drawdown above three basis points. Follow and fade move ten percentage points between extremes from an equal target. Defend targets 10% cash. Reset targets equal weights. Hold leaves positions untouched.

### Resolve
Use the higher unrounded simulated ending value with a documented tie tolerance in the local build. Production uses checked fixed-point math and identical integer rounding for both portfolios and the independent verifier. Stale or missing required observations void a match. A delayed call cannot select a more favourable price.

### What the player sees
“Violet finished ahead by 0.6 basis points in this 90-second simulation.” Show signed returns, costs, price source, rule version, timestamp and decision history. Record wins, draws, losses and voids separately. One result says nothing about future profits. Distinct wallets do not establish distinct people.

## 04 / Experiment B on Solana devnet
### Persistent records
Use a Solana program with an immutable strategy account per version and a separate ownership asset. Preserve creator attribution across transfers. Derive a unique match account for every challenge. Keep all mutable portfolio state there to avoid concurrent matches writing to one shared strategy. Index finalized results off-chain for discovery.

### MagicBlock execution
Freeze rules and the eligible feed list before one VRF request. Bind its callback to the match and reject repeats. Delegate temporary match state to an Ephemeral Rollup. Schedule bounded, retry-safe evaluations with cranks. Verify feed addresses, owner, scale, timestamp, confidence limits and the maximum age before scoring. Pin the same sample for both players.
The host documents asset-dependent rollup writes every 50–200 ms. Measure observed feed age separately. Do not claim application latency from the provider figure. Sponsor funding, expiry, retry limits and recovery must be explicit. No automation needs to run while a strategy has no challenger.

### Acceptance test
Wallet A publishes, disconnects and remains absent. B initiates a challenge. Capture randomness, every price sample, each action and the final transaction. Independently recompute the exact settlement. At least one day later C challenges the same unchanged strategy without A signing. Repeat after a duplicate callback, a missed checkpoint and concurrent challenges. Require one settlement or a traceable void per match.
A read-only RPC response is preliminary connectivity evidence. Until the complete test passes, keep offline execution and transferable ownership labelled as planned.

## 05 / Delivery sequence
### December 16–17   •   Prototype
Ship the historical arena, rule editor and decision replay. Confirm supported feeds, program deployment access, devnet funding and scheduler availability. Start the first disconnected-wallet trial immediately so there is time for a later challenger.

### December 18–19   •   Verify
Run C’s challenge and compare the verifier with settlement. Log every failed attempt. Test feed gaps, retries, invalid rules and double settlement. If persistent execution fails, keep the historical build available as a clearly labelled prototype and report exactly which dependency failed.

### December 20–21   •   Playtest and submit
Ask five unfamiliar players to launch a match unaided. Record time to first match, correct explanation of the result, voluntary rematches and changes to rules. Treat the results as usability observations. Check Android layouts, reconnect behaviour and keyboard access. Prepare an accessible repository, deployment, integration explorer links and honest demo script. Confirm the official cutoff before submission. December 21 is the internal target. Keep the demo recording separate from the prototype.

### Evidence and references
MagicBlock oracle cadence and implementation
https://docs.magicblock.gg/pages/tools/oracle/introduction
Automation and retry requirements
https://docs.magicblock.gg/pages/solutions/prediction-markets
Host announcement and submission portal
https://luma.com/9psgd8hp
https://build.magicblock.app/?stage=blitz#submit
Historical data and reproduction
https://github.com/binance/binance-public-data
Run churn.py after the included audit. The data cover six dates, a fixed basket and simulated execution. No inference about human skill or retention follows from these ranks.
