const test = require("node:test");
const assert = require("node:assert/strict");
const { lock } = require("../devnet/capture.cjs");
const { replay } = require("../devnet/verify.cjs");
const { addresses } = require("../devnet/feeds.cjs");
const d = lock([7, 12, 1]);
function sample() {
  return {
    defender: structuredClone(d),
    challenger: lock([21, 8, 1], undefined, d.signature),
    start: 100,
    snapshots: Array.from({ length: 7 }, (_, i) => ({
      slot: i + 10,
      now: 100 + i * 15,
      quotes: Array.from({ length: 5 }, (_, k) => ({
        ts: 100 + i * 15,
        p: String(100000 + i * (k + 1)),
      })),
    })),
  };
}
test("same defender, two independent challengers, deterministic outcomes", () => {
  const a = sample(),
    b = sample();
  assert.notEqual(a.challenger.signer, b.challenger.signer);
  assert.deepEqual(replay(a), replay(structuredClone(a)));
  assert.deepEqual(replay(a).sides, replay(b).sides);
  assert.notEqual(replay(a).digest, replay(b).digest);
});
test("flat markets conserve simulated value", () => {
  const a = sample();
  a.snapshots.forEach((s) => s.quotes.forEach((q) => (q.p = "100000")));
  assert.equal(replay(a).winner, "draw");
  assert.equal(replay(a).sides[0].final, "1000000000000");
});
test("reject modified rules, target substitution and self play", () => {
  const a = sample();
  a.defender.message = a.defender.message.replace("12", "13");
  assert.throws(() => replay(a));
  assert.throws(() => replay({ ...sample(), defender: lock([7, 12, 1]) }));
  assert.throws(() =>
    replay({
      ...sample(),
      challenger: lock([1, 2, 3], undefined, d.signature),
    }),
  );
  assert.throws(() => replay({ ...sample(), challenger: d }));
});
test("reject stale, missing, duplicated, reordered or invalid data", () => {
  for (const bad of [
    (a) => a.pop(),
    (a) => a[1].quotes.pop(),
    (a) => (a[1].quotes[1].ts = 101),
    (a) => (a[2].slot = 11),
    (a) => (a[3].quotes[0].p = "0"),
    (a) => (a[4].now += 6),
  ]) {
    const x = sample();
    bad(x.snapshots);
    assert.throws(() => replay(x));
  }
});
test("SOL/USD derives the documented account", () =>
  assert.equal(
    addresses[2].toBase58(),
    "ENYwebBThHzmzwPLAQvCucUTsjyfBSZdD9ViXksS4jPu",
  ));
test("archived matches have distinct challengers and the same defender", () => {
  const fs = require("node:fs"),
    path = require("node:path");
  const dir = path.join(__dirname, "..", "devnet", "evidence");
  const docs = fs
    .readdirSync(dir)
    .filter((x) => x.endsWith(".json"))
    .sort()
    .map((x) => JSON.parse(fs.readFileSync(path.join(dir, x))));
  assert.ok(docs.length >= 2);
  const seen = new Set();
  const page = fs.readFileSync(
    path.join(__dirname, "..", "index.html"),
    "utf8",
  );
  for (const [index, doc] of docs.entries()) {
    assert.deepEqual(doc.defender, docs[0].defender);
    assert(!seen.has(doc.challenger.signer));
    seen.add(doc.challenger.signer);
    if (index) assert.ok(doc.start > docs[index - 1].snapshots[6].now);
    const result = replay(doc);
    assert.ok(page.includes(result.digest));
    for (const side of result.sides) assert.ok(page.includes(side.final));
  }
});
test("decoder rejects wrong owner, swapped feeds, future timestamps and excessive confidence", () => {
  const { decode } = require("../devnet/feeds.cjs");
  const buf = Buffer.alloc(134);
  Buffer.from("eaa10e24acef0fe8","hex").copy(buf);
  buf.writeUInt32LE(8,89);
  buf[40] = 1;
  addresses[2].toBuffer().copy(buf, 41);
  buf.writeBigInt64LE(12345000000n, 73);
  buf.writeBigInt64LE(1000n, 93);
  const record = () => ({
    owner: "PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd",
    data: [buf.toString("base64"), "base64"],
  });
  assert.equal(decode(record(), 2, 1001).p, "12345000000");
  assert.throws(() => decode({ ...record(), owner: "wrong" }, 2, 1001));
  assert.throws(() => decode(record(), 3, 1001));
  assert.throws(() => decode(record(), 2, 999));
  buf.writeBigUInt64LE(200000000n, 81);
  assert.throws(() => decode(record(), 2, 1001));
});
test("V10 reads both oracle snapshots and refuses unrecognized layouts",()=>{
  const {decode}=require('../devnet/feeds.cjs');
  const {catalog}=require('../program/draw.cjs');
  const {PublicKey}=require('@solana/web3.js');
  const keys=catalog.map(c=>new PublicKey(c.address));
  for(const tape of [require('../devnet/basket.json'),require('../devnet/basket-v10.json')]){
    for(const row of tape.snapshots)row.accounts.forEach((a,i)=>{
      const b=Buffer.from(a.data[0],'base64');
      const read=bytes=>decode({...a,data:[bytes.toString("base64"),"base64"]},i,row.now,keys);
      assert.equal(read(b).ts,tape.start+15*tape.snapshots.indexOf(row));
      assert.throws(()=>read(b.subarray(0,-1)));
      for(const offset of [0,40,41,89]){
        const copy=Buffer.from(b);copy[offset]^=1;
        assert.throws(()=>read(copy));
      }
    });
  }
});
