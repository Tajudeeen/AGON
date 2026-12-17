const test = require("node:test");
const assert = require("node:assert/strict");
const { PublicKey } = require("@solana/web3.js");
const { result } = require("../program/client.cjs");
const { expectedAccount, verifySettlement } = require("../program/settlement.cjs");
const record = require("../program/raw.json");

const [program, match, strategy, challenger] = [1,2,3,4].map(i =>
  new PublicKey(Buffer.alloc(32,i)));
const opening = {program, match, strategy, challenger,
  start: record.start, rules: [[7,12,1], [21,8,1]]};
const {expected} = expectedAccount(record, opening);
const info = {owner:program, address:match, executable:false, data:expected};

test("full replay checks both exact balances, not just winner order", () => {
  const report = verifySettlement(info, opening, record);
  assert.equal(report.winner, "challenger");
  assert.deepEqual(report.balances, ["999639213555","999736339223"]);
  const data = Buffer.from(expected);
  data.writeBigUInt64LE(data.readBigUInt64LE(80)+1n,80);
  assert.equal(result({...info,data},program).winner,report.winner);
  assert.throws(()=>verifySettlement({...info,data},opening,record),/byte 80/);
});

test("reject changes to identities, rules, actions, prices, positions and timestamps", () => {
  for (const i of [8,40,72,88,96,144,147,219,224,503,504,544,583]) {
    const data = Buffer.from(expected);
    data[i] ^= 1;
    assert.throws(()=>verifySettlement({...info,data},opening,record), /settlement mismatch/);
  }
  assert.throws(()=>verifySettlement({...info, address:strategy},opening,record),/wrong match/);
  assert.throws(()=>verifySettlement({...info, executable:true},opening,record),/executable/);
  assert.throws(()=>verifySettlement(info,{...opening,rules:[[0,5,10],[21,8,1]]},record),/opening rules/);
  for (const state of [1,3]) {
    const data = Buffer.from(expected);
    data[0] = state;
    assert.throws(()=>verifySettlement({...info,data},opening,record), /void|unsettled/);
  }
});

test("reject altered normalized quotes, missing raw bytes and substituted feeds", () => {
  const check = change => {
    const copy = structuredClone(record);
    change(copy.snapshots[3]);
    verifySettlement(info,opening,copy);
  };
  assert.throws(()=>check(row=>row.quotes[0].p="10000"),/oracle bytes disagree/);
  assert.throws(()=>check(row=>row.accounts.pop()),/missing oracle bytes/);
  assert.throws(()=>check(row=>row.accounts.reverse()),/feed ID/);
});

test("pulse verification rejects a one-second timestamp change even if balances match",()=>{
  const changed=structuredClone(record);
  const row=changed.snapshots[2];
  const raw=Buffer.from(row.accounts[4].data[0],"base64");
  row.quotes[4].ts--;
  raw.writeBigInt64LE(BigInt(row.quotes[4].ts),93);
  row.accounts[4].data[0]=raw.toString("base64");
  assert.equal(verifySettlement(info,opening,changed,"indexed").matchedBytes,584);
  assert.throws(()=>verifySettlement(info,opening,changed,"pulse"),/wrong checkpoint second/);
  assert.throws(()=>verifySettlement(info,opening,changed,"unknown"),/unknown checkpoint mode/);
});
