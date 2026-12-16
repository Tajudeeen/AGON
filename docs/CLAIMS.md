# AGON | Claims approved for prototype review

## Pitch today

AGON is a prototype for 90-second contests between player-built rules. Both portfolios use simulated balances and the same market observations. The goal is to let challengers face a published strategy while its creator is offline.

## Match result template

“{A} finished ahead of {B} by {difference} basis points in this 90-second simulation.” For equal scores show “Draw.” For missed observations show “Void • incomplete price data.” Show both signed returns, market basket, UTC time range, cost model, rules version and replay link. Use enough precision to explain the ranking. Exclude voids from standings and report them separately.

## Leaderboard

Use “Match record” with wins, draws, losses, distinct opposing wallets and eligible games. Define points share as (wins + half of draws) divided by eligible games. Display the time range and rules version. Separate the creator from the current holder. Distinct wallets can belong to one person. Results describe these simulations only. They cannot establish trading expertise or predict future returns.

## Evidence required before changing the wording

Only claim offline reuse after two challengers settle against the same immutable strategy with the creator disconnected, including a later challenge across days. Record addresses, timestamps and transaction links. Only label a result independently verified after replaying recorded prices and rules to the same score. Label historical replays, live feeds and simulated balances individually. State exactly what token ownership grants. Never imply ownership of basket assets.
 
MagicBlock documents asset-dependent rollup account updates every 50–200 ms at https://docs.magicblock.gg/pages/tools/oracle/introduction . This is separate from application latency and delivered price age. Omit timing claims from the pitch until measured on the demo environment.
