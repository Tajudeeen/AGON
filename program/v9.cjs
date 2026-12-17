// Unsigned only. Nonce must be fresh and retained with the match receipt.
const {deriveMatch,delegateDerived}=require('./pda.cjs');
const draw=require('./draw_client.cjs');
function open(o,nonce){
  const {match,bump}=deriveMatch(o.programId,o.player,nonce);
  if(o.match&&!match.equals(o.match))throw Error('match seed mismatch');
  const [,ix]=draw.open({...o,match});
  ix.keys[0].isSigner=false;
  const tail=Buffer.alloc(41);
  tail.set(nonce);
  tail[32]=bump;
  tail.writeBigUInt64LE(BigInt(o.rent),33);
  ix.data=Buffer.concat([ix.data,tail]);
  ix.data[0]=7;
  return ix;
}
module.exports={open,delegateDerived};

const assert=require('node:assert/strict');
const {PublicKey}=require('@solana/web3.js');
const sdk=require('@magicblock-labs/ephemeral-rollups-sdk');
const {checkDelegation}=require('./keeper.cjs');
const {finishDraw}=require('./draw_exit.cjs');
const {catalog}=require('./draw.cjs');
const {inspect}=require('./titles.cjs');
const programId=new PublicKey('Eo1kHxpmJdswf9aMqUFqQWMB5oWTeGBt1fDfX2nZmRPV');

// Read a consistent finalized strategy/title pair. Do not treat a listing
// as a verified match result or a unique human.
async function discover(base){
  const rows=await base.getProgramAccounts(programId,{commitment:'finalized',filters:[
    {dataSize:72},{memcmp:{offset:0,bytes:'3'}}]});
  const results=[];
  for(let i=0;i<rows.length;i+=50){
    const keys=rows.slice(i,i+50).flatMap(({pubkey,account})=>
      [pubkey,new PublicKey(account.data.subarray(40,72))]);
    const {context,value}=await base.getMultipleAccountsInfoAndContext(keys,'finalized');
    for(let j=0;j<keys.length;j+=2){
      const strategy=keys[j],title=keys[j+1];
      if(!value[j]||!value[j+1])continue;
      const identity=inspect(programId,strategy,title,value[j],value[j+1]);
      results.push({strategy,title,...identity,slot:context.slot});
    }
  }
  return results;
}
function checked(o,nonce){
  assert(o.programId.equals(programId),'not AGON V9');
  assert(deriveMatch(programId,o.player,nonce).match.equals(o.match),'match seed mismatch');
}
async function enter(base,er,o,nonce,entropy){
  checked(o,nonce);
  const delegation=await checkDelegation(base,o.match,o.validator,656);
  const schedule=draw.plan(o,entropy);
  const {value:[account,...feeds]}=await er.getMultipleAccountsInfoAndContext(
    [o.match,...schedule.basket.map(x=>new PublicKey(x.address))],'confirmed');
  assert(account?.owner.equals(programId)&&!account.executable,'wrong ER owner');
  const expected=Buffer.alloc(656);
  const opening={strategy:String(o.strategy),challenger:String(o.player),start:Number(o.start),rules:[o.defense,o.rules]};
  expected.set(require('./handoff.cjs').initial(opening));
  expected.set(schedule.crank.toBuffer(),584);
  expected.set(entropy,616);
  expected.set(schedule.basket.map(x=>catalog.indexOf(x)),648);
  assert(expected.equals(account.data),'ER opening mismatch');
  assert(feeds.length===5&&feeds.every((f,i)=>f&&!f.executable&&
    String(f.owner)==='PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd'&&
    [134,144].includes(f.data.length)&&f.data[40]===1&&f.data.readUInt32LE(89)===8&&
    f.data.subarray(0,8).toString('hex')==='eaa10e24acef0fe8'&&f.data.subarray(41,73).equals(new PublicKey(schedule.basket[i].address).toBuffer())),
    'draw feeds unavailable');
  return {delegation,...schedule};
}
async function exit(base,er,o,nonce,entropy,tape){
  checked(o,nonce);
  const {slot}=await checkDelegation(base,o.match,o.validator,656);
  const account=await er.getAccountInfo(o.match,'confirmed');
  const bytes=Buffer.from(account.data);
  const verified=finishDraw(o,{...account,address:o.match},entropy,tape);
  const record=sdk.delegationRecordPdaFromDelegatedAccount(o.match);
  return {...verified,async confirm(){
    const {context,value:[restored,r]}=await base.getMultipleAccountsInfoAndContext(
      [o.match,record],{commitment:'finalized',minContextSlot:slot});
    assert(!r&&restored?.owner.equals(programId)&&!restored.executable&&bytes.equals(restored.data),
      'finalized return pending or inconsistent');
    return {slot:context.slot,outcome:verified.outcome};
  }};
}
Object.assign(module.exports,{programId,discover,enter,exit});
