// Local orchestration for agon_titles_hydra.so. No wallet or network side effects.
const {PublicKey,TransactionInstruction,SYSVAR_CLOCK_PUBKEY}=require('@solana/web3.js');
const {createCommitAndUndelegateInstruction}=require('@magicblock-labs/ephemeral-rollups-sdk');
const {allocate,validate,result}=require('./client.cjs');
const {crankAddress,checkDelegation}=require('./keeper.cjs');
const {expectedAccount}=require('./settlement.cjs');
const {hydraPlan}=require('./hydra.cjs');

const size=616;
const key=(pubkey,isSigner=false,isWritable=false)=>({pubkey,isSigner,isWritable});
function valid(o){
  const roles=[o.programId,o.match,o.strategy,o.title,o.player,o.sponsor];
  if(roles.some(x=>x.equals(PublicKey.default))||new Set(roles.map(String)).size!==roles.length)
    throw Error('conflicting duel roles');
  validate(o.rules);
  return crankAddress(o.sponsor,o.match).crank;
}
function open(o){
  const crank=valid(o);
  const {player,match,programId,strategy,title,rules,rent}=o;
  const keys=[key(match,true,true),key(strategy),key(player,true),key(SYSVAR_CLOCK_PUBKEY),key(title)];
  return [allocate(programId,player,match,size,rent),
    new TransactionInstruction({programId,keys,data:Buffer.from([1,...rules,...crank.toBytes()])})];
}
function state(o,account){
  const crank=valid(o), b=Buffer.from(account.data);
  if(!o.match.equals(account.address)||!account.owner.equals(o.programId)||account.executable!==false||b.length!==size||
      !b.subarray(584).equals(crank.toBuffer())||!b.subarray(8,40).equals(o.strategy.toBuffer())||
      !b.subarray(40,72).equals(o.player.toBuffer())||!b.subarray(216,219).equals(Buffer.from(o.rules)))
    throw Error('scheduled match mismatch');
  validate(o.defense);
  if(!b.subarray(144,147).equals(Buffer.from(o.defense))||
    b.readBigUInt64LE(72)!==o.start)throw Error("opening mismatch");
  return b;
}
// This builder is also used for offline wire tests. Only prepare() checks delegation.
function template(o){
  valid(o);
  for(const a of [o.authority,o.cranker])
    if([o.title,o.strategy,o.player].some(k=>a.equals(k)))throw Error('scheduler role overlaps duel');
  return hydraPlan({...o,verifyTrigger:true});
}
async function prepare(connection,o,erMatch){
  const b=state(o,erMatch);
  if(b[0]!==1||b[1]!==0)throw Error('match already advanced');
  const start=b.readBigUInt64LE(72);
  if(typeof o.now!=='bigint'||o.now<start||o.now>start+5n)throw Error('opening window missed');
  if(!o.validator||o.validator.equals(PublicKey.default))throw Error('missing validator');
  const delegation=await checkDelegation(connection,o.match,o.validator,size);
  return {delegation,...template(o)};
}
function finish(o,account,record){
  const b=state(o,account);
  if(b[0]!==2 && !(b[0]===3&&b[1]<=6&&b[2]===0))throw Error('match still active');
  if(b[0]===2){
    if(!record)throw Error('missing evidence');
    const {expected}=expectedAccount(record,{start:Number(o.start),strategy:o.strategy,
      challenger:o.player,rules:[o.defense,o.rules]},'pulse');
    if(!b.subarray(0,584).equals(expected))throw Error('settlement mismatch');
  }
  const outcome=b[0]===3?{winner:'void',missed:b[1]}:
    result({...account,data:b.subarray(0,584)},o.programId);
  return {outcome,cancel:template(o).cancel,
    commit:createCommitAndUndelegateInstruction(o.authority,[o.match])};
}
module.exports={open,template,prepare,finish,size};
