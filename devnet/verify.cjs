const { verify, createPublicKey, createHash } = require("node:crypto");
const { PublicKey } = require("@solana/web3.js");
const { ids } = require("./feeds.cjs");
const assert = require("node:assert/strict");
function authenticate(entry, target = null) {
  const { message, signer, signature } = entry;
  const der = Buffer.concat([
    Buffer.from("302a300506032b6570032100", "hex"),
    new PublicKey(signer).toBuffer(),
  ]);
  assert(
    verify(
      null,
      Buffer.from(message),
      createPublicKey({ key: der, type: "spki", format: "der" }),
      Buffer.from(signature, "base64"),
    ),
    "signature",
  );
  const { rules, version, assets, target: actual } = JSON.parse(message);
  assert.equal(version, 1);
  assert.deepEqual(assets, Object.keys(ids));
  assert.equal(actual, target);
  assert(
    Array.isArray(rules) &&
      rules.length === 3 &&
      rules.every((r) => Number.isInteger(r) && r >= 0 && r < 25) &&
      new Set(rules.map((r) => Math.floor(r / 5))).size === 3,
    "rules",
  );
  return rules;
}
const total = (a) => a.reduce((x, y) => x + y, 0n);
function portfolio(rules, prices, observe) {
  // billionths of one simulated unit. Round down marked values and put target dust in cash.
  let v = 1000000000000n,
    peak = v,
    pos = Array(5)
      .fill(v / 5n)
      .concat(0n),
    prev,
    steps = [];
  const scale = 1000000000n;
  for (let i = 1; i <= 6; i++) {
    const before = observe && pos.slice();
    const q = prices[i].map((p, j) => {
      let old = prices[i - 1][j];
      pos[j] = (pos[j] * p) / old;
      return ((p - old) * scale) / old;
    });
    if (observe) observe(pos.map((x, j) => x - before[j]));
    v = total(pos);
    if (v > peak) peak = v;
    if (i === 6) {
      prev = q; // Final returns are stored even though there is no closing trade.
      break;
    }
    const high = (a) => a.indexOf(a.reduce((x, y) => (x > y ? x : y)));
    let h = high(q),
      l = high(q.map((x) => -x)),
      k = prev && high(prev);
    const flags = [
      prev && q[h] > 0n && q[h] > prev[h],
      prev && prev[k] > 0n && q[k] < 0n,
      total(q) < 0n,
      q[h] - q[l] > 500000n,
      v * 10000n < peak * 9997n,
    ];
    const rule = rules.find((r) => flags[Math.floor(r / 5)]) ?? null;
    const action = rule === null ? 4 : rule % 5;
    if (action !== 4) {
      const weights = Array(5).fill(action === 2 ? 18n : 20n);
      if (action < 2 && h !== l) {
        weights[h] = action ? 10n : 30n;
        weights[l] = action ? 30n : 10n;
      }
      pos = weights.map((w) => (v * w) / 100n);
      pos.push(v - total(pos));
    }
    steps.push({ checkpoint: i, rule, action, value: String(v) });
    prev = q;
  }
  return { steps, final: String(v), peak, positions: pos, previous: prev };
}
function score(rules, prices) {
  const { steps, final } = portfolio(rules, prices);
  return { steps, final };
}
function replay(record) {
  const { defender, challenger, snapshots, start } = record;
  const a = authenticate(defender),
    b = authenticate(challenger, defender.signature);
  assert.notEqual(defender.signer, challenger.signer);
  assert(Number.isSafeInteger(start) && snapshots.length === 7);
  const prices = snapshots.map(({ slot, now, quotes }, i) => {
    assert(
      Number.isSafeInteger(slot) &&
        slot > 0 &&
        (!i || slot > snapshots[i - 1].slot),
      "slot",
    );
    assert(
      Number.isSafeInteger(now) &&
        now >= start + 15 * i &&
        now <= start + 15 * i + 5,
      "checkpoint",
    );
    assert.equal(quotes.length, 5);
    return quotes.map(({ p, ts }, j) => {
      assert(
        typeof p === "string" &&
          /^[1-9]\d{0,18}$/.test(p) &&
          BigInt(p) <= 9223372036854775807n,
      );
      assert(
        Number.isSafeInteger(ts) &&
          ts <= now &&
          ts >= now - 5 &&
          (!i || ts > snapshots[i - 1].quotes[j].ts),
        "timestamp",
      );
      return BigInt(p);
    });
  });
  const sides = [score(a, prices), score(b, prices)];
  const [x, y] = sides.map((s) => BigInt(s.final));
  return {
    digest: createHash("sha256").update(JSON.stringify(record)).digest("hex"),
    sides,
    winner: x === y ? "draw" : x > y ? "defender" : "challenger",
  };
}
module.exports = { authenticate, score, replay, portfolio };
if (require.main === module)
  console.log(
    JSON.stringify(
      replay(JSON.parse(require("fs").readFileSync(process.argv[2]))),
      null,
      2,
    ),
  );
