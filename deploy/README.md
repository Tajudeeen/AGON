# AGON • Solana devnet deployment

Extract the complete folder first. On Windows with Node.js 22+ installed, open Launch.cmd. On other platforms run node start.cjs and visit http://127.0.0.1:8743/ in your extension browser. Only the local machine can reach this server. Keep the terminal open.

Switch to Solana Devnet. Connect the wallet listed on the page. Verify the program ID, wallet, network, estimated costs and SHA-256 of agon.so. Choose Sign and deploy on Devnet and review each request. There are 14 transactions on a fresh deployment. Some wallets group approvals. Never enter private keys or a recovery phrase.

Each signature authorizes only the instructions displayed in your wallet. Reject unexpected recipients or mainnet requests. If interrupted, reconnect with the same wallet and package. Confirmed chunks are skipped. A partial buffer holds rent until deployment. The final transaction creates the executable and assigns upgrade authority to the connected wallet. The page checks the bytes, owner and authority before reporting success.

This is a fixed-basket prototype. No ER delegation, autonomous scheduling, VRF or real-money game is enabled. Do not send funds to the program address.

## Mobile package

From the repository root, build the program and run
`node deploy/pack.cjs PUBLIC_WALLET_ADDRESS ../AGON-Mobile --mobile`.
Use an empty output folder outside the repository. Serve that directory at the root of a trusted HTTPS origin and open it in Phantom. The generated configuration is public and bound to the supplied address. Only a public address belongs in this command.

The static build connects directly to Tatum and Solana devnet. The hosted V6 page also uses a same-origin RPC relay. This static package leaves the optional relay disabled. Users on limited connections may need to wait through countdowns. Keep the page open and review network, cost and authority before signing.

## V8 recovery for the fixed-basket program

The original V7 upload was complete but the devnet loader rejected the v0 executable. V8 builds sBPF v3. For the exact known legacy image the signing page preserves the original address seeds, checks the full digest and prepares two header writes plus deployment in one atomic transaction. It checks the buffer again after signing. Opening a V7 page cannot perform this recovery.

Run `node deploy/check_repair.cjs PUBLIC_WALLET_ADDRESS` from the repository root for an unsigned devnet simulation of a complete pending V7 upload. This checks simulated executable status, exact bytes, upgrade authority and buffer closure. It never sends a transaction. The recorded simulation at slot 533970701 estimated 447,900 lamports including the transaction fee. Rent and fees can change.

Run `python deploy/test_loader.py repair` for a disposable LiteSVM run, and `python tests/mobile_package.py` for browser signing tests. A fresh deployment still requires 14 transactions. This package contains only the fixed-basket program. The draw consumer and test doubles must stay separate.
