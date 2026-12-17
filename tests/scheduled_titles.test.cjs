const test=require('node:test');
const assert=require('node:assert/strict');
const {Keypair,SystemInstruction,Transaction,SYSVAR_INSTRUCTIONS_PUBKEY}=require('@solana/web3.js');
const sdk=require('@magicblock-labs/ephemeral-rollups-sdk');
const {open,template,prepare,finish}=require('../program/scheduled_titles.cjs');
const {expectedAccount}=require('../program/settlement.cjs');
const record=require('../program/raw.json');
const key=()=>Keypair.generate().publicKey;
function fixture(){
  const o={programId:key(),player:key(),strategy:key(),match:key(),title:key(),rent:4000000,
    defense:[7,12,1],rules:[21,8,1],start:BigInt(record.start),sponsor:key(),authority:key(),
    cranker:key(),validator:key(),now:BigInt(record.start),currentSlot:10000n,
    intervalSlots:100n,iterations:96n,feeLimit:5000n,budget:480000n};
  const data=Buffer.alloc(616);
  data[0]=1;
  data.set(o.strategy.toBuffer(),8);
  data.set(o.player.toBuffer(),40);
  data.writeBigUInt64LE(o.start,72);
  data.set(o.defense,144);
  data.set(o.rules,216);
  data.set(template(o).crank.toBuffer(),584);
  const account={data,owner:o.programId,address:o.match,executable:false};
  const target={data:Buffer.alloc(616),owner:sdk.DELEGATION_PROGRAM_ID,executable:false,lamports:1};
  const receipt={...target,data:Buffer.concat([Buffer.alloc(8),o.validator.toBuffer()])};
  const rpc={async getMultipleAccountsInfoAndContext([match,pda],commitment){
    assert(match.equals(o.match)&&pda.equals(sdk.delegationRecordPdaFromDelegatedAccount(match)));
    assert.equal(commitment,'confirmed');
    return {context:{slot:12000},value:[target,receipt]};
  }};
  return {o,account,rpc,target,receipt};
}
test('title plan binds the crank, checks delegation and schedules one match without the title',async()=>{
  const {o,rpc,account}=fixture();
  const [allocate,ix]=open(o);
  assert.equal(SystemInstruction.decodeCreateAccount(allocate).space,616);
  const {crank,execution,delegation,create}=await prepare(rpc,o,account);
  assert.equal(delegation.validator,String(o.validator));
  assert.deepEqual(ix.data.subarray(4),crank.toBuffer());
  assert.equal(create.data[101],8);
  assert(execution[1].keys.at(-1).pubkey.equals(SYSVAR_INSTRUCTIONS_PUBKEY));
  assert.deepEqual(execution[1].keys.filter(k=>k.isWritable).map(k=>k.pubkey),[o.match]);
  for(const [feePayer,ixs] of [[o.player,[allocate,ix]],[o.sponsor,[create]],[o.cranker,execution]]){
    const tx=new Transaction({feePayer,recentBlockhash:key().toBase58()}).add(...ixs);
    assert(tx.serialize({requireAllSignatures:false}).length<=1232);
  }
});
test('refuse an unexpected validator, late start, wrong match, swapped crank or insufficient budget',async()=>{
  const {o,rpc,account,target}=fixture();
  for(const change of [{validator:key()},{now:o.start+6n},{sponsor:key()},{match:key()},
       {budget:479999n},{defense:[8,12,1]},{player:key()},{authority:o.title}]){
    await assert.rejects(prepare(rpc,{...o,...change},account));
  }
  target.data=Buffer.alloc(584);
  await assert.rejects(prepare(rpc,o,account),/delegated/);
});
test('only terminal state yields exit instructions and altered settlement fails replay',()=>{
  const {o,account}=fixture();
  assert.throws(()=>finish(o,account),/active/);
  const {expected}=expectedAccount(record,{strategy:o.strategy,challenger:o.player,
    rules:[o.defense,o.rules],start:record.start},'pulse');
  account.data.set(expected);
  assert.throws(()=>finish(o,account),/evidence/);
  const {commit,cancel}=finish(o,account,record);
  assert(commit.programId.equals(sdk.MAGIC_PROGRAM_ID));
  assert(commit.keys[2].pubkey.equals(o.match));
  assert(cancel.keys[1].pubkey.equals(template(o).crank));
  account.data[224]^=1;
  assert.throws(()=>finish(o,account,record),/settlement/);
});
