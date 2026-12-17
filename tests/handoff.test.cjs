const test=require('node:test');
const assert=require('node:assert/strict');
const {PublicKey}=require('@solana/web3.js');
const sdk=require('@magicblock-labs/ephemeral-rollups-sdk');
const {handoff,initial}=require('../program/handoff.cjs');
const {opening,info}=require('../program/local-match.json');
const capture=require('../program/raw.json');
test('fixed duel requires observed delegation and finalized identical restoration',async()=>{
  const v=PublicKey.unique(), h=handoff(opening,v);
  const a={owner:new PublicKey(opening.program),lamports:1,executable:false,data:initial(opening)};
  const target={...a,owner:sdk.DELEGATION_PROGRAM_ID};
  const receipt={...target,data:Buffer.concat([Buffer.alloc(8),v.toBuffer()])};
  const feed={owner:new PublicKey('PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd'),executable:false};
  let value=[a,null];
  const base={getMultipleAccountsInfoAndContext:async()=>({context:{slot:4},value})};
  const er={getMultipleAccountsInfoAndContext:async()=>({value:[a,...Array(5).fill(feed)]}),
    getAccountInfo:async()=>({...a,data:Buffer.from(info.data,'hex')})};
  assert((await h.plan(base)).innerOnly.programId.equals(sdk.DELEGATION_PROGRAM_ID));
  await assert.rejects(h.enter(base,er,8),/not delegated/);
  value=[target,receipt];
  await assert.rejects(handoff(opening,PublicKey.unique()).enter(base,er,8),/validator/);
  assert((await h.enter(base,er,8)).driver);
  const exit=await h.exit(base,er,capture);
  await assert.rejects(exit.confirm(),/still present/);
  value=[a,null];
  await assert.rejects(exit.confirm(),/bytes differ/);
  value=[await er.getAccountInfo(),null];
  assert.deepEqual((await exit.confirm()).outcome,exit.outcome);
});

test('derived match pins player, nonce and SDK return seeds',async()=>{
  const {openDerived,deriveMatch}=require('../program/pda.cjs');
  const program=new PublicKey(opening.program), player=new PublicKey(opening.challenger);
  const nonce=Buffer.alloc(32,7);
  const {match,nonceHex,instruction}=openDerived(program,player,new PublicKey(opening.strategy),
    opening.rules[1],nonce,5000000);
  assert.equal(instruction.data.length,45);
  assert.equal(instruction.data.readBigUInt64LE(37),5000000n);
  assert.deepEqual(instruction.keys.filter(k=>k.isSigner).map(k=>k.pubkey),[player]);
  const o={...opening,match:match.toBase58(),nonceHex};
  const v=PublicKey.unique();
  assert.throws(()=>handoff({...o,nonceHex:'00'.repeat(32)},v),/seed mismatch/);
  const account={owner:program,lamports:5000000,executable:false,data:initial(o)};
  const base={getMultipleAccountsInfoAndContext:async()=>({context:{slot:1},value:[account,null]})};
  const {innerOnly,delegate}=await handoff(o,v).plan(base);
  assert(delegate.programId.equals(program));
  assert.deepEqual(delegate.keys.filter(k=>k.isSigner).map(k=>k.pubkey),[player]);
  assert.equal(delegate.data[0],8);
  assert.deepEqual(delegate.data.subarray(1),innerOnly.data);
  const {seeds,bump}=deriveMatch(program,player,nonce);
  assert.equal(instruction.data[36],bump);
  assert.deepEqual(innerOnly.data,sdk.createDelegateInstruction(
    {payer:player,delegatedAccount:match,ownerProgram:program},{validator:v,seeds}).data);
});
