const { read, ids } = require("./feeds.cjs");
const { Keypair } = require("@solana/web3.js");
const { writeFileSync, readFileSync } = require("node:fs");
const { sign, createPrivateKey } = require("node:crypto");
const { setTimeout: sleep } = require("node:timers/promises");
function lock(rules, key = Keypair.generate(), target = null) {
  const message = JSON.stringify({
    version: 1,
    rules,
    target,
    assets: Object.keys(ids),
  });
  const pk = createPrivateKey({
    format: "der",
    type: "pkcs8",
    key: Buffer.concat([
      Buffer.from("302e020100300506032b657004220420", "hex"),
      key.secretKey.slice(0, 32),
    ]),
  });
  return {
    message,
    signer: key.publicKey.toBase58(),
    signature: sign(null, Buffer.from(message), pk).toString("base64"),
  };
}
async function capture() {
  const [dest, existing] = process.argv.slice(2);
  if (!dest) throw Error("Provide new output filename");
  const defender = existing
    ? JSON.parse(readFileSync(existing)).defender
    : lock([7, 12, 1]);
  const challenger = lock([21, 8, 1], Keypair.generate(), defender.signature);
  require("./verify.cjs").authenticate(defender);
  const snapshots = [];
  const { rpc } = require("./rpc.cjs");
  await rpc("getSlot", [], 30000);
  const start = Date.now();
  for (let n = 0; n < 7; n++) {
    const due = start + 15000 * n;
    while (due - Date.now() > 2900) {
      await sleep(2200);
      await rpc("getSlot", [], 2500).catch(() => {});
    }
    await sleep(Math.max(0, due - Date.now()));
    const row = await read();
    if (!row || row.now > Math.floor(due / 1000) + 5)
      throw Error("void: missed checkpoint " + n);
    snapshots.push(row);
    console.log(n, row.slot, row.now);
  }
  require("./verify.cjs").replay({
    defender,
    challenger,
    start: Math.floor(start / 1000),
    snapshots,
  });
  writeFileSync(
    dest,
    JSON.stringify(
      { defender, challenger, start: Math.floor(start / 1000), snapshots },
      null,
      2,
    ) + "\n",
    { flag: "wx" },
  );
}
if (require.main === module)
  capture().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { lock };
