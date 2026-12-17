// Reconstruct the v1 account from a separate capture and the match opening.
// No price, action or balance from the account under test feeds the replay.
const assert = require("node:assert/strict");
const { PublicKey } = require("@solana/web3.js");
const { decode, addresses } = require("../devnet/feeds.cjs");
const { portfolio, replay } = require("../devnet/verify.cjs");
const { result } = require("./client.cjs");
const pinned = require("./feeds.json");

function expectedAccount(record, opening, mode = "indexed") {
  assert(["indexed", "pulse"].includes(mode), "unknown checkpoint mode");
  const audit = replay(record); // signatures, target, clock, order and quote age
  assert.deepEqual(addresses.map(k => k.toBase58()), pinned, "basket mismatch");
  assert.equal(record.start, opening.start, "start mismatch");
  const strategy = new PublicKey(opening.strategy);
  const challenger = new PublicKey(opening.challenger);
  assert(!strategy.equals(challenger), "strategy cannot challenge itself");
  const prices = [];
  for (const [i, row] of record.snapshots.entries()) {
    assert.equal(row.accounts?.length, 5, "missing oracle bytes");
    prices.push(row.accounts.map((account, j) => {
      const quote = decode(account, j, row.now);
      assert.deepEqual(quote, row.quotes[j], "oracle bytes disagree with quote");
      if (mode === "pulse")
        assert.equal(quote.ts, opening.start + 15*i, "wrong checkpoint second");
      const p = BigInt(quote.p);
      assert(p <= 10n ** 16n, "price exceeds program limit");
      if (i) {
        const old = prices[i-1][j];
        assert(p <= 2n*old && old <= 2n*p, "invalid price jump");
      }
      return p;
    }));
  }

  const expected = Buffer.alloc(584);
  expected.set([2, 7, ["draw","defender","challenger"].indexOf(audit.winner)]);
  expected.set(strategy.toBytes(), 8);
  expected.set(challenger.toBytes(), 40);
  expected.writeBigUInt64LE(BigInt(record.start), 72);
  prices.flat().forEach((p, i) => expected.writeBigUInt64LE(p, 224 + 8*i));
  record.snapshots[6].quotes.forEach(({ts}, i) =>
    expected.writeBigUInt64LE(BigInt(ts), 504 + 8*i));

  [record.defender, record.challenger].forEach((entry, side) => {
    const { rules } = JSON.parse(entry.message);
    assert.deepEqual(rules, opening.rules[side], "opening rules mismatch");
    const { steps, final, peak, positions, previous } = portfolio(rules, prices);
    assert(peak < (1n << 44n) && BigInt(final) > 0n, "invalid value");
    const offset = 80 + side*72;
    [BigInt(final), peak, ...positions].forEach((v, i) =>
      expected.writeBigUInt64LE(v, offset + 8*i));
    expected.set(rules, offset + 64);
    expected.set(steps.map(s => s.rule ?? 255), offset + 67);
    if (!side) previous.forEach((v,i) => expected.writeBigInt64LE(v,544 + i*8));
  });
  return {expected, audit};
}

function verifySettlement(info, opening, record, mode = "indexed") {
  const program = new PublicKey(opening.program);
  assert.equal(info.executable, false, "executable match");
  assert(new PublicKey(info.address).equals(new PublicKey(opening.match)), "wrong match");
  const decoded = result({...info, owner:new PublicKey(info.owner)}, program);
  const {expected, audit} = expectedAccount(record, opening, mode);
  const mismatch = expected.findIndex((byte,i) => info.data[i] !== byte);
  assert.equal(mismatch, -1, "settlement mismatch at byte " + mismatch);
  return { winner:decoded.winner, balances:decoded.sides.map(s => String(s.nanoUnits)),
    capture:audit.digest, matchedBytes:expected.length };
}
module.exports = { verifySettlement, expectedAccount };

if (require.main === module) {
  const fs = require("node:fs");
  const {info, opening} = JSON.parse(fs.readFileSync(0, "utf8"));
  const record = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  assert(/^[a-f0-9]{1168}$/.test(info.data), "expected 584 hex-encoded bytes");
  info.data = Buffer.from(info.data, "hex");
  const mode = process.argv[3] ?? "indexed";
  console.log(JSON.stringify(verifySettlement(info, opening, record, mode)));
}
