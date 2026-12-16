const test = require("node:test");
const assert = require("node:assert/strict");
const {PublicKey} = require("@solana/web3.js");
const sdk = require("@magicblock-labs/ephemeral-rollups-sdk");
const {keeper,crankAddress,checkDelegation} = require("../program/keeper.cjs");
const {opening,info} = require("../program/local-match.json");

function read(seconds, index=0) {
  const data=Buffer.from(info.data,"hex");
  data.set([1,index,0]);
  return {...info, data, now:opening.start+seconds};
}

test("tries three times, then requests a void only after the grace window",()=>{
  const poll=keeper(opening,24);
  for (let i=0;i<3;i++) {
    const d=poll(read(i));
    assert.equal(d.kind,"tick");
    assert.equal(d.attempt,i+1);
    assert.deepEqual([...d.ix.data],[2,0]);
    assert.equal(poll(read(i)).kind,"wait");
  }
  assert.equal(poll(read(5)).kind,"wait");
  assert.equal(poll(read(6)).kind,"requestVoid");
  const late=read(7);
  late.data[0]=3;
  assert.equal(poll(late).kind,"void");
  assert.equal(poll(read(8)).kind,"void");
});

test("a stale view, early poll or wrong match cannot advance a duel",()=>{
  const poll=keeper(opening,24);
  assert.equal(poll(read(14,1)).kind,"wait");
  assert.equal(poll(read(15,0)).kind,"stale");
  assert.equal(poll(read(12,1)).kind,"stale");
  for(const field of ["owner","address"])
    assert.throws(()=>poll({...read(15,1),[field]:opening.strategy}),/wrong match/);
  for (const offset of [8,40,72,144,216]) {
    const changed=read(15,1);
    changed.data[offset]^=1;
    assert.throws(()=>poll(changed),/opening mismatch/);
  }
  assert.equal(poll(read(15,1)).index,1);
  assert.equal(poll(read(30,2)).index,2);
});

test("stop when unfunded or expired without inventing settlement",()=>{
  assert.throws(()=>keeper(opening,0),/budget/);
  const poll=keeper(opening,1);
  assert.equal(poll(read(0)).budget,0);
  assert.equal(poll(read(1)).reason,"budget");
  assert.equal(keeper(opening,24)(read(106,6)).reason,"expired");
  const final={...info,data:Buffer.from(info.data,"hex"),now:opening.start+106};
  assert.equal(poll(final).kind,"settled");
});

test("delegation must belong to this match and expected ER validator",async()=>{
  const validator=new PublicKey(opening.challenger);
  const match=new PublicKey(opening.match);
  const target={owner:sdk.DELEGATION_PROGRAM_ID,executable:false,lamports:1,data:Buffer.alloc(584)};
  const record={...target,data:Buffer.concat([Buffer.alloc(8),validator.toBuffer()])};
  const rpc={async getMultipleAccountsInfoAndContext([a,r],commitment){
    assert(a.equals(match));
    assert(r.equals(sdk.delegationRecordPdaFromDelegatedAccount(match)));
    assert.equal(commitment,"confirmed");
    return {context:{slot:42},value:[target,record]};
  }};
  assert.equal((await checkDelegation(rpc,match,validator)).slot,42);
  await assert.rejects(checkDelegation(rpc,match,opening.strategy),/validator/);
  record.data=Buffer.alloc(39);
  await assert.rejects(checkDelegation(rpc,match,validator),/record/);
  target.owner=validator;
  await assert.rejects(checkDelegation(rpc,match,validator),/delegated/);
});

test("Hydra address changes with sponsor or match",()=>{
  const a=crankAddress(opening.strategy,opening.match);
  assert(a.crank.equals(crankAddress(opening.strategy,opening.match).crank));
  assert(!a.crank.equals(crankAddress(opening.program,opening.match).crank));
  assert(!a.crank.equals(crankAddress(opening.strategy,opening.challenger).crank));
});
