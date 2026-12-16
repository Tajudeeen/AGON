# Experiment B • 16 December 2026

**Partial.** The creator signed once. A second recorder process used the unchanged signed rule message without the creator key. Both challengers used ephemeral test keys. Samples came from MagicBlock EU devnet. The application cannot yet settle autonomously on Solana.

## Execution history

The first attempt missed checkpoint 2. A shorter connection timeout and retry failed at checkpoint 4. A parallel connection experiment failed during initial sampling. All three attempts were discarded without substituting historical prices. The recorder now warms one persistent connection and uses read-only slot requests between checkpoints. Separate, successful captures are preserved in evidence. Capture files include public keys and signatures only.

The Solana devnet RPC requestAirdrop method returned HTTP 410 and no funded deployer was available. No program upload or mainnet transaction was attempted. The compiled program now runs locally in LiteSVM. Public testing still requires a funded devnet fee payer and MagicBlock delegation. The public website faucet excludes automated requests.

## Outstanding proof

1. Bind signed rule versions, match ID, challenge nonce and a frozen eligible feed list to program state before VRF selection.
2. Enforce sample boundaries, verified owners, price age, replay safety and timeout recovery in delegated program state.
3. Exercise MagicBlock scheduled execution with the creator and challenger clients closed. Confirm each update is applied only once and a failed checkpoint can be voided.
4. Commit the final result to Solana and replay the recorded quotes independently against that result.
5. Confirm another challenger can reuse the same published account on a later day without the creator signing. Record program IDs, explorer links and failure traces.
