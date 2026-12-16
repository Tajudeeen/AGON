# AGON v1 · local Solana program

The C program runs as an SBF v0 executable in LiteSVM. No public deployment or network transactions are required. The account model uses new signer accounts created with SystemProgram and owned by AGON. There is no transfer of real portfolio assets.

## Reproduce

From the repository root with Node 22+ and Python 3.11 or 3.12:

```sh
npm ci
npm test
cd program
python -m pip install -r requirements.txt
python build.py
python test_vm.py
```

build.py uses Zig's Clang BPF target and a minimal ELF packer limited to one relocation-free text section. No syscall relocations or CPI are supported. This is a local prototype. Validate against the supported Solana deployment toolchain and a real validator before any deployment.

## Client contract

client.cjs builds unsigned instructions. Allocate and initialize each account in the same transaction. Use a fresh keypair for every new strategy and match. Fetch rent for the sizes below from the target cluster.

1. Publish a 64-byte immutable strategy. The creator and new strategy sign. Rules are three ordered codes with distinct conditions. Each code equals five times the condition plus the action.
2. Open a 584-byte match. The new match and challenger sign. The program copies both rule sets and the strategy address. It rejects the creator as a challenger. The strategy is read-only.
3. Anyone can submit the next checkpoint. The program reads Clock and five pinned pricing accounts. It rejects early, repeated or out-of-order ticks, stale feeds, wrong owners or identities and excessive uncertainty. Submit tick zero within five seconds of opening. The next six ticks are due every 15 seconds. A late next tick marks the match void. A caller must still submit that tick.
4. Read the final state with result(). It checks owner, size, state and winner, then returns integer balances, action history, strategy address, challenger and price tape. One simulated unit is a billion stored units.

A per-tick price change beyond a factor of two is rejected. Arithmetic truncates ratios toward zero and retains allocation dust as cash. Prices and total value are bounded before multiplication. The fixed basket matches devnet/feeds.cjs.

## Evidence boundary

The first two archives retained normalized quotes only. Their local fixtures reconstruct the account fields consumed by the program. Tests sign transactions using fresh local keys, not the original signers. Advancing the simulated clock by a day tests reuse without waiting a day. The 50 seeded synthetic rounds test arithmetic and branching, not adoption or game balance.

LiteSVM injects accounts into a single ledger. Real MagicBlock feeds live on an ER. Getting the match there, scheduling ticks, VRF selection, committing results back to Solana, and a real cross-day retry remain untested. No mint, transfer instructions, public rankings or financial settlement are implemented.

The third replay in raw.json uses 35 complete account data buffers from MagicBlock Asia devnet, seven checkpoints at slots 1345066872–1345075853. The VM loads those bytes with the captured owners and executable flags. The client decodes all prices and compares them with the normalized tape. This is a local replay of a devnet observation, not an authenticated proof of historical prices. The recorded bytes contain no private keys.
