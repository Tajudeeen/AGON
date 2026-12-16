# AGON • Solana devnet deployment

Extract the complete folder first. On Windows with Node.js 22+ installed, open Launch.cmd. On other platforms run node start.cjs and visit http://127.0.0.1:8743/ in your extension browser. Only the local machine can reach this server. Keep the terminal open.

Switch to Solana Devnet. Connect the wallet listed on the page. Verify the program ID, wallet, network, estimated costs and SHA-256 of agon.so. Choose Sign and deploy on Devnet and review each request. There are 14 transactions on a fresh deployment. Some wallets group approvals. Never enter private keys or a recovery phrase.

Each signature authorizes only the instructions displayed in your wallet. Reject unexpected recipients or mainnet requests. If interrupted, reconnect with the same wallet and package. Confirmed chunks are skipped. A partial buffer holds rent until deployment. The final transaction creates the executable and assigns upgrade authority to the connected wallet. The page checks the bytes, owner and authority before reporting success.

This is a fixed-basket prototype. No ER delegation, autonomous scheduling, VRF or real-money game is enabled. Do not send funds to the program address.
