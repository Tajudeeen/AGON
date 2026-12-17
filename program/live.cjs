// Devnet only. Signers belong to the caller. No key or automatic wallet funding.
const assert=require('node:assert/strict');
const {PublicKey,Transaction,SYSVAR_CLOCK_PUBKEY}=require('@solana/web3.js');
const {createHash,randomBytes}=require('node:crypto');
const {inspect}=require('./titles.cjs');
const {deriveMatch}=require('./pda.cjs');
const {programId,open,delegateDerived,enter,exit}=require('./v9.cjs');
const {crankAddress,ER_HYDRA}=require('./keeper.cjs');
const {catalog}=require('./draw.cjs');
const {select}=require('./draw_client.cjs');
const {decode}=require('../devnet/feeds.cjs');
const {validate}=require('./client.cjs');
const genesis='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
const hash=b=>createHash('sha256').update(b).digest('hex');
const digest='1d8fbf24843873a66c30a84824a4ec4ac21a40b96d10a788be57fd49175d0a09';
const loader=new PublicKey('BPFLoaderUpgradeab1e11111111111111111111111');
const [data]=PublicKey.findProgramAddressSync([programId.toBuffer()],loader);
const feeds=catalog.map(x=>new PublicKey(x.address));
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function verifyProgram(p,d){
 assert(p?.executable&&p.owner.equals(loader)&&p.data.readUInt32LE()===2&&p.data.subarray(4).equals(data.toBuffer()),'unknown program');
 assert(d&&!d.executable&&d.owner.equals(loader)&&d.data.readUInt32LE()===3&&
   hash(d.data.subarray(45,45+40136))===digest&&!d.data.subarray(45+40136).some(Boolean),'V10 required');
}
// MagicBlock can expose the raw executable directly under Loader V4.
function verifyRegion(p,d){
 if(p?.owner.equals(new PublicKey('LoaderV411111111111111111111111111111111111'))){
  assert(p.executable&&p.data.length===40136&&hash(p.data)===digest,'incorrect ER executable');
  assert(d&&!d.executable&&d.owner.equals(loader)&&d.data.readUInt32LE()===3&&
    d.data.subarray(45,45+40136).equals(p.data)&&!d.data.subarray(45+40136).some(Boolean),'incorrect ER program data');
  return;
 }
 verifyProgram(p,d);
}
function snapshot(result){
 const {context,value:[clock,...accounts]}=result;
 assert(clock?.data.length===40&&accounts.length===8,'incomplete checkpoint');
 const now=Number(clock.data.readBigInt64LE(32));
 return {slot:context.slot,now,accounts:accounts.map(a=>({
  owner:String(a.owner),executable:a.executable,data:[a.data.toString('base64'),'base64']}))};
}
async function prepare(base,er,input,nonce=randomBytes(32)){
 assert.equal(await base.getGenesisHash(),genesis);
 const {player,strategy,title,validator,sponsor,authority,cranker,rules}=input;
 validate(rules);
 const {match}=deriveMatch(programId,player,nonce);
 const {context,value:[p,d,s,t,old]}=await base.getMultipleAccountsInfoAndContext([programId,data,strategy,title,match],'finalized');
 verifyProgram(p,d);
 assert(!old,'match already exists');
 const {creator,holder,rules:defense}=inspect(programId,strategy,title,s,t);
 assert(!player.equals(creator)&&!player.equals(holder),'use an independent challenger');
 const {value:[ep,ed,hydra]}=await er.getMultipleAccountsInfoAndContext([programId,data,ER_HYDRA],'confirmed');
 verifyRegion(ep,ed);
 assert(hydra?.executable,'scheduler unavailable');
 const health=snapshot(await er.getMultipleAccountsInfoAndContext([SYSVAR_CLOCK_PUBKEY,...feeds],'confirmed'));
 health.accounts.forEach((a,i)=>decode(a,i,health.now,feeds));
 const rent=await base.getMinimumBalanceForRentExemption(656);
 assert(Number.isSafeInteger(rent)&&rent>0&&rent<=10000000,'unexpected match rent');
 const o={programId,player,strategy,title,validator,sponsor,authority,cranker,match,rules:[...rules],defense,rent};
 return {o,nonce,ix:open(o,nonce),record:{strategy:String(strategy),strategyHash:hash(s.data),creator:String(creator),
   slot:context.slot,player:String(player),match:String(match),nonce:nonce.toString('hex'),rules:o.rules,defense,receipts:[]}};
}
async function signAndSend(connection,signer,instructions,stage,save){
 const block=await connection.getLatestBlockhash('confirmed');
 const tx=new Transaction({feePayer:signer.publicKey,recentBlockhash:block.blockhash}).add(...instructions);
 const message=tx.serializeMessage();
 const signed=await signer.signTransaction(tx);
 assert(signed.serializeMessage().equals(message)&&signed.verifySignatures()&&signed.signatures.length===1,'changed transaction');
 const bytes=signed.serialize();
 const signature=require('bs58').encode(signed.signature);
 await save({stage,signature,blockhash:block.blockhash,expiry:block.lastValidBlockHeight});
 assert.equal(await connection.sendRawTransaction(bytes,{preflightCommitment:'confirmed',maxRetries:2}),signature);
 const {value}=await connection.confirmTransaction({...block,signature},'confirmed');
 assert.equal(value.err,null,stage+' failed');
 return signature;
}
async function duel({base,er,player,operator,strategy,title,rules,validator,intervalSlots,feeLimit,budget,save}){
 assert(typeof save==='function','durable receipt sink required');
 assert(!player.publicKey.equals(operator.publicKey),'separate ER operator required');
 assert(BigInt(intervalSlots)>0n&&BigInt(feeLimit)>0n&&BigInt(feeLimit)*106n<=BigInt(budget),'check schedule budget');
 const {o,nonce,ix,record}=await prepare(base,er,{player:player.publicKey,strategy,title,rules,validator,
   sponsor:operator.publicKey,authority:operator.publicKey,cranker:operator.publicKey});
 const persist=async receipt=>{if(receipt)record.receipts.push(receipt);await save(structuredClone(record))};
 await persist();
 await signAndSend(base,player,[ix],'request draw',persist);
 const until=Date.now()+120000;
 let entropy;
 while(Date.now()<until){
  const account=await base.getAccountInfo(o.match,'confirmed');
  if(!account||account.data[0]===4){await wait(800);continue}
  const b=account.data;
  assert(account.owner.equals(programId)&&b.length===656&&b[0]===1&&b[1]===0&&
    b.subarray(8,40).equals(strategy.toBuffer())&&b.subarray(40,72).equals(o.player.toBuffer())&&
    b.subarray(584,616).equals(crankAddress(o.sponsor,o.match).crank.toBuffer()),'draw void or invalid');
  entropy=b.subarray(616,648);o.start=b.readBigUInt64LE(72);
  record.entropy=entropy.toString('hex');record.start=Number(o.start);
  record.callbackHistory=(await base.getSignaturesForAddress(o.match,{limit:5},'confirmed')).filter(x=>!x.err).map(x=>x.signature);
  await persist();break;
 }
 assert(entropy,'callback pending, check match before retry');
 await signAndSend(base,player,[delegateDerived(programId,o.player,nonce,validator)],'delegate',persist);
 const now=await er.getSlot('confirmed');
 Object.assign(o,{currentSlot:BigInt(now),intervalSlots:BigInt(intervalSlots),iterations:106n,feeLimit:BigInt(feeLimit),budget:BigInt(budget)});
 const plan=await enter(base,er,o,nonce,entropy);
 record.validator=String(validator);record.crank=String(plan.crank);record.operator=String(operator.publicKey);
 record.tape={start:record.start,snapshots:[]};
 await signAndSend(er,operator,[plan.create],'schedule',persist);
 // The scheduler supplies execution. Never synthesize a missing oracle sample.
 const selected=select(entropy).map(f=>catalog.indexOf(f));
 for(let i=0;i<7;i++){
  const due=record.start+15*i;
  assert(due<=Date.now()/1000+130,'unexpected clock');
  await wait(Math.max(0,due*1000-Date.now()-250));
  for(let attempts=0;;attempts++){
   const row=snapshot(await er.getMultipleAccountsInfoAndContext([SYSVAR_CLOCK_PUBKEY,...feeds],'confirmed'));
   if(row.now>=due&&selected.every(j=>decode(row.accounts[j],j,row.now,feeds).ts===due)){
    record.tape.snapshots.push(row);await persist();break;
   }
   assert(row.now<=due+1&&attempts<8,'missing exact oracle second, retain match for inspection');
   await wait(140);
  }
 }
 await wait(2000);
 const finished=await exit(base,er,o,nonce,entropy,record.tape);
 await signAndSend(er,operator,[finished.cancel],'cancel schedule',persist);
 await signAndSend(er,operator,[finished.commit],'return',persist);
 for(let i=0;i<20;i++){
  await wait(1800);
  try{record.final=await finished.confirm();break}
  catch(e){if(!e.message.includes('return pending'))throw e}
 }
 assert(record.final,'return pending, inspect receipt');
 await persist();return record;
}
module.exports={verifyRegion,prepare,duel,verifyProgram,signAndSend,snapshot};
