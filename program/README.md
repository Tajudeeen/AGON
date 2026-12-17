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

## Verify the full local settlement

From the repository root, run the following after installing dependencies.

```sh
node program/settlement.cjs program/raw.json < program/local-match.json
(cd program && python build.py && python test_vm.py)
node devnet/embed.cjs
```

The first command compares a saved LiteSVM result with a reconstruction from the opening, signed capture rules and 35 raw oracle account samples. It checks the owner and match address against the opening, then compares all 584 bytes, including rule triggers, closing returns, positions, cash, peaks, timestamps and winner. The capture signatures cover the rules. The captured observations and local account identifiers are supplied evidence. A successful comparison cannot authenticate historical RPC responses or prove a transaction landed on Solana.

The VM test also starts two overlapping matches on the same immutable strategy after dropping the creator keys. It alternates their transactions, omits one 45-second checkpoint and submits the late tick at 60 seconds. Only that match goes void. Duplicate ticks fail and the other result remains unchanged. This exercises interleaved execution in one local VM. It does not measure validator concurrency or run a scheduler.

To deliberately replace the example with a fresh run, execute `python test_vm.py --export` from this directory. The local public addresses change on each export. The file contains public identifiers and account bytes only. Rebuild the viewer with `node devnet/embed.cjs` from the root. The viewer displays a build-time comparison, with no RPC requests.

## Bounded checkpoint driver

Run `python test_vm.py` from this directory after the build. For the raw capture, the test removes both challenger keys and the creator key before ticking. The local driver reads the VM clock and account bytes, then builds the next unsigned instruction. A disposable VM payer signs. The test drops one send at 30s, retries one second later, and skips a separate match's 45s observation. It checks the late void and the complete independent settlement.

| Decision | Limit |
| --- | --- |
| Due time | Opening time plus 15 seconds per checkpoint, including checkpoint zero |
| Submission | At most one attempt per observed second, three per checkpoint through due time plus five seconds |
| Late checkpoint | Up to three attempts to request a void using the outstanding index. Never substitute another sample |
| Funding | A local test payer covers fees. Limit each driver to 24 attempts including void requests |
| Expiry | Stop sending after 105 seconds. Report recovery required until a terminal account is observed |
| Recovery | Re-read the account. A separate funded caller can submit the missed index to record a void. Never infer a win or void from a timeout |

The attempt budget lives in one process. A restart resets it. The program itself rejects duplicate indices. A production scheduler must persist its budget and reconcile outstanding transactions before retrying. Polling uses the chain clock, not wall time. In this local test the harness supplies the clock and feeds.

### MagicBlock boundary

The SDK preflight reads the match and its delegation record in one confirmed request and checks the expected validator. Tests use mock RPC data. The Hydra address helper derives the ephemeral crank address from the sponsor and match-specific seed. Neither helper delegates an account or installs a schedule.

The v1 executable accepts an explicit checkpoint index. Its relocation-free build has no CPI support. A repeating instruction with a fixed index cannot advance a duel. A separate on-chain adapter or program revision is required to derive the index from current state, verify the scheduled caller and invoke the checkpoint. The existing wallet deployment package only covers v1.

For a future ER run, fund a dedicated sponsor PDA before starting a match, set a cancellation authority, quote ephemeral rent and reject insufficient funding. Use a finite iteration count and derive the first slot from the ER clock. Slot cadence must be measured against the five-second grace window. Cancel on terminal state, reconcile any missed tick, then commit the result. No sponsor is funded by this test.

See [MagicBlock scheduled instructions](https://docs.magicblock.gg/pages/tools/crank/introduction) and [Hydra implementation](https://docs.magicblock.gg/pages/tools/crank/implementation).

## Five-of-eight basket experiment

Run `node devnet/basket_demo.cjs` from the root to score three predetermined test vectors against one recorded 90-second window. Run `npm test` for duplicate requests, altered contexts, wrong signers, expiry, subset coverage and invalid prices. To collect a new window install Python requests, then run `python devnet/capture_basket.py NEW_FILE.json`. Rebuild the viewer with `node devnet/embed.cjs` after checking and replacing the recording.

The model binds the program, queue, match, strategy, creator, challenger, ordered rules, nonce, slot, time and eight feed definitions before the simulated callback. The nonce and clock must come from a trusted opening. The 120-second expiry is an AGON test setting. The registry rejects repeated callbacks within a process. A SHA-256 stream and rejection sampling choose five distinct assets without modulo bias. Both strategies receive identical prices. A feed failure invalidates the replay rather than changing the draw.

The three samples use fixed inputs 0, 1 and 2 in separate test runs, with dummy identities and a recorded price window. The local signer flag, pending request map and clock are test inputs. They cannot establish that a real oracle signed, that a request persisted across restarts or that players committed before these prices were recorded. Do not pass this simulator a wallet key. The v1 Solana program still uses five fixed feeds.

A future program needs a persistent request account, signed opening, real VRF invocation, scoped callback verification by the Solana runtime, a trusted clock, and support for the selected feed addresses in every checkpoint. The current deployment package cannot run that version.

- [MagicBlock VRF quickstart](https://docs.magicblock.gg/pages/verifiable-randomness-functions-vrfs/how-to-guide/quickstart)
- [Callback validation](https://docs.magicblock.gg/pages/verifiable-randomness-functions-vrfs/how-to-guide/best-practices)
- [Feed IDs and exponents](https://github.com/magicblock-labs/real-time-pricing-oracle/blob/main/pyth_lazer_list.json)

## Recurring checkpoint experiment

Build this variant separately in the program directory after installing the dependencies above.

```sh
python build.py --pulse
python test_vm.py --pulse
```

The build writes `agon_pulse.so`. The desktop and mobile packers continue to read `agon.so`. Do not use the experimental binary in a v1 package.

The test submits the same two instruction bytes `[3, 1]` every time. The program reads the next checkpoint from match state, ignores early calls and finished matches, and refuses the indexed v1 instruction. A disposable payer signs each local transaction. The clock and the five feed accounts determine the outcome. The caller cannot specify a price.

A quote must carry the scheduled Unix second. Delivery can be up to five seconds late while the same sample is available. A later timestamp fails, even if the price is unchanged. The next valid tick after the grace period marks the match void. The independent verifier takes a trusted mode argument. Pass `pulse` after the capture filename when checking this variant. Without that argument the verifier uses v1 timing.

| LiteSVM scenario | Observed behavior |
| --- | --- |
| Both recorded windows, first five feeds | Seven checkpoints each. Duplicate calls left state unchanged. The signed raw capture matched all 584 bytes. |
| Miss at 30 seconds, quote still present | Applied once at 31 seconds. Settled at 90 seconds. |
| Outage from 45 through 50 seconds | Void at 51 seconds. |
| One feed replaces the 30-second quote | Rejected five retries. Void at 36 seconds. |

The cadence test assumes 96 one-second opportunities and holds recorded prices between observations. The example slot rate and fee ceiling are test inputs. The planner bounds the requested iterations and estimated cost locally. It does not reserve funds or enforce a budget on-chain. The VM harness advances time and submits transactions. There is no Hydra registration, caller authentication, delegation or network execution. A live test must measure how often the required five quotes coexist. Multiple updates can share a Unix second, so a timestamp alone does not identify a unique update within that second.

## Hydra instruction rehearsal and exact-slot experiment

The [Hydra instruction builder](hydra.cjs) prepares unsigned create, trigger, checkpoint and cancel instructions. The rollup program is `eHyd5BU8QffvHi4GnXwxrK4WpS7pM2x9UGKHBWii7mf`. The JavaScript SDK's base-layer Hydra ID would derive a different crank. The test pins a sponsor-bound address independently derived in Python with solders and compares the encoded template with a compiled transaction. No transaction is submitted. The fee ceiling is local and excludes rent.

This targets the permissionless local pulse handler only. The handler cannot authenticate Hydra. A live adapter still needs a funded sponsor, stored crank address, instructions sysvar and top-level caller check. The rollup must create and trigger the schedule, then commit the result. See [hydra-api 0.2.1](https://docs.rs/crate/hydra-api/0.2.1/source/src/instruction.rs) and [the SDK caller check](https://docs.rs/crate/ephemeral-rollups-sdk/0.20.1/source/src/crank/verify.rs).

Reproduce from the repository root after installing the normal VM dependencies.

```sh
node devnet/availability.cjs devnet/schedule-samples.json
(cd program && python build.py --pulse && python test_vm.py --pulse)
(cd program && python build.py --slot-lock && python test_vm.py --slot-lock)
```

The slot experiment builds `agon_slot.so` with a separate 592-byte match layout. It records the opening slot and accepts only that slot plus 1,500 slots per checkpoint. The opening tick must occur in the opening slot. The next call after a missed slot makes the match void. No rolling forward and no fallback to an indexed instruction. This is a test of one timing policy. It does not prevent inconsistent updates within one slot or demonstrate live Hydra execution. Neither experimental program is in the signing package.
