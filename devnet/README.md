# AGON • offline challenge experiment

Run from the project root using Node 22+ and Python 3.11+. Install the JavaScript dependencies with npm ci. The optional local SVM test needs solders 0.29.0.

```sh
npm test
node devnet/capture.cjs /tmp/first.json
node devnet/capture.cjs /tmp/second.json /tmp/first.json
node devnet/verify.cjs /tmp/second.json
python devnet/crosscheck.py /tmp/first.json /tmp/second.json
python devnet/svm.py /tmp/first.json /tmp/second.json
```

The first process generates a disposable Ed25519 defender and a separate challenger. Only a signed rule snapshot survives. The second process imports that snapshot and creates a new challenger. Every challenger signs its rules and the target signature. Both experiments use the same fixed basket. A wallet signature proves control of a key at signing time. It does not identify a person or prove when the message was signed.

The client reads BTC, ETH, SOL, XRP and DOGE USD accounts in one getMultipleAccounts call per checkpoint on MagicBlock EU devnet. It checks feed key, owner, verification flag, positive price, confidence bound, age, order and slot progress. Sampling uses seven scheduled checkpoints at 15-second intervals, a five-second acceptance window and a five-second maximum quote age. A timeout voids the attempt. Feed IDs follow the [MagicBlock list](https://github.com/magicblock-labs/real-time-pricing-oracle/blob/main/pyth_lazer_list.json).

The scorer marks balances in billionths of a simulated unit. Holdings round down, return ratios truncate toward zero at nine decimals and unassigned target dust stays in cash. The independent Python implementation compares every chosen rule, checkpoint value and final balance with Node. The browser's recorded-duel panel shows these values. The practice editor still uses the original floating-point simulator.

## Trust boundaries

The signed messages cover the rules, not the sampled quotes. The recorder is trusted for price provenance, timing and selection. The digest covers compact JSON in captured property order and detects changes only against a separately retained digest. A fresh digest does not authenticate a replacement price stream. The local Solana VM exercises the Ed25519 precompile and duplicate transaction protection only. Replay protection at the match level, randomness, scheduled on-chain execution and final settlement require the future AGON program.

Never deposit funds. No keys are saved or required. No transactions are sent to a public chain.

The separate compiled SBF experiment is documented in [program](../program/README.md). New captures retain account bytes alongside normalized quotes. Set AGON_REGION=as to use Asia instead of EU. The original signed replay verifier checks normalized quotes. The local program independently checks the captured account bytes.
