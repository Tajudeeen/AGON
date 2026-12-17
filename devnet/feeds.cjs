const { PublicKey } = require("@solana/web3.js");
const { rpc } = require("./rpc.cjs");
const owner = new PublicKey("PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd");
// IDs and exponent -8 from magicblock-labs/real-time-pricing-oracle/pyth_lazer_list.json
const ids = { BTC: 1, ETH: 2, SOL: 6, XRP: 14, DOGE: 13 };
function feedAddress(id) {
  return PublicKey.findProgramAddressSync(
      ["price_feed", "pyth-lazer", String(id)].map((s) => Buffer.from(s)),
      owner,
    )[0];
}
const addresses = Object.values(ids).map(feedAddress);
function decode(v, i, now, expected = addresses) {
  if (
    !v ||
    v.owner !== owner.toBase58() ||
    v.executable ||
    v.data[1] !== "base64"
  )
    throw Error("wrong account " + i);
  const b = Buffer.from(v.data[0], "base64");
  if (
    ![134,144].includes(b.length) ||
    b.subarray(0,8).toString('hex') !== 'eaa10e24acef0fe8' ||
    b.readUInt32LE(89)!==8 ||
    b[40] !== 1 ||
    !b.subarray(41, 73).equals(expected[i].toBuffer())
  )
    throw Error("layout or feed ID " + i);
  const p = b.readBigInt64LE(73),
    conf = b.readBigUInt64LE(81),
    ts = Number(b.readBigInt64LE(93));
  if (p <= 0n || p>10000000000000000n || conf * 100n > p || ts > now || ts < now - 5)
    throw Error("invalid price, confidence or age " + i + " " + (now - ts));
  return { p: p.toString(), ts };
}
async function read() {
  const r = await rpc(
    "getMultipleAccounts",
    [addresses.map((a) => a.toBase58()), { encoding: "base64" }],
    5000,
  );
  const now = Math.floor(Date.now() / 1000);
  if (r.value.length !== 5) throw Error("missing feeds");
  const quotes = r.value.map((v, i) => decode(v, i, now));
  return { slot: r.context.slot, now, quotes, accounts: r.value.map(v => ({ owner:v.owner, data:v.data, executable:v.executable })) };
}
module.exports = { read, decode, ids, addresses, feedAddress };
if (require.main === module) read().then(console.log);
