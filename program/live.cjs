// Devnet only. Signers belong to the caller. No key or automatic wallet funding.
const assert=require('node:assert/strict');
const {PublicKey,TransactionInstruction,Transaction,SYSVAR_CLOCK_PUBKEY}=require('@solana/web3.js');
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
const {withJournal,once,matchesCheckpoint,scheduleAnchor,observationAudit,supervise}=require('./recovery.cjs');
async function runJournal(file,params){
 return withJournal(file,state=>duel({...params,...state}));
}
async function runSupervised(file,params){
 return withJournal(file,async({previous,save})=>{
  let persisted=previous;
  const checkpoint=async state=>{await save(state);persisted=structuredClone(state)};
  return supervise(()=>duel({...params,previous:structuredClone(persisted),save:checkpoint}),()=>persisted,wait);
 });
}
async function duel({base,er,player,operator,strategy,title,rules,validator,intervalSlots,feeLimit,budget,save,previous}){
 assert(typeof save==='function','durable receipt sink required');
 assert(!player.publicKey.equals(operator.publicKey),'separate ER operator required');
 assert(BigInt(intervalSlots)>0n&&BigInt(feeLimit)>0n&&BigInt(feeLimit)*106n<=BigInt(budget),'check schedule budget');
 const identity={player:String(player.publicKey),operator:String(operator.publicKey),strategy:String(strategy),
  title:String(title),validator:String(validator),rules:[...rules],intervalSlots:String(intervalSlots),feeLimit:String(feeLimit),budget:String(budget)};
 let o,nonce,ix,record;
 if(previous){
  assert.deepEqual(previous.identity,identity,'resume with original participants and schedule');
  record=previous;
  nonce=Buffer.from(record.nonce,'hex');
  assert.equal(nonce.length,32);
  const {match}=deriveMatch(programId,player.publicKey,nonce);
  assert.equal(String(match),record.match);
  assert.equal(await base.getGenesisHash(),genesis);
  const [p,d,s,t]=await base.getMultipleAccountsInfo([programId,data,strategy,title],'finalized');
  verifyProgram(p,d);
  const {rules:defense}=inspect(programId,strategy,title,s,t);
  assert.equal(hash(s.data),record.strategyHash);
  assert(Number.isSafeInteger(record.rent)&&record.rent>0&&record.rent<=10000000,'unexpected journal rent');
  assert.equal(record.strategy,identity.strategy);
  assert.equal(record.player,identity.player);
  assert.deepEqual(record.rules,identity.rules);
  assert.deepEqual(defense,record.defense);
  const [ep,ed]=await er.getMultipleAccountsInfo([programId,data],'confirmed');
  verifyRegion(ep,ed);
  o={programId,player:player.publicKey,strategy,title,match,validator,rules,defense,sponsor:operator.publicKey,
    authority:operator.publicKey,cranker:operator.publicKey,rent:record.rent};
  if(record.final)return record;
  ix=open(o,nonce);
 }else{
  ({o,nonce,ix,record}=await prepare(base,er,{player:player.publicKey,strategy,title,rules,validator,
   sponsor:operator.publicKey,authority:operator.publicKey,cranker:operator.publicKey}));
  Object.assign(record,{identity,rent:o.rent,operator:identity.operator,validator:identity.validator});
 }
 const persist=async receipt=>{if(receipt)record.receipts.push(receipt);await save(structuredClone(record))};
 const send=(conn,signer,instructions,stage)=>once(conn,record,stage,()=>signAndSend(conn,signer,instructions,stage,persist));
 await persist();
 await send(base,player,[ix],'request draw');
 if(record.terminal){
  const restored=await base.getAccountInfo(o.match,'finalized');
  const {delegationRecordPdaFromDelegatedAccount}=require('@magicblock-labs/ephemeral-rollups-sdk');
  if(restored?.owner.equals(programId)&&hash(restored.data)===record.terminal&&
    !await base.getAccountInfo(delegationRecordPdaFromDelegatedAccount(o.match),'finalized')){
   record.final={returned:true,state:restored.data[0],match:record.match};await persist();return record;
  }
  const returning=record.receipts.filter(r=>r.stage==='return').at(-1);
  if(returning){
   const {value:[status]}=await er.getSignatureStatuses([returning.signature],{searchTransactionHistory:true});
   assert(status?.confirmationStatus==='finalized'&&status.err,'return pending, inspect original receipt');
  }
 }
 const until=Date.now()+135000;
 let entropy;
 if(record.entropy){
  entropy=Buffer.from(record.entropy,'hex');o.start=BigInt(record.start);
 }else
 while(Date.now()<until){
  const account=await base.getAccountInfo(o.match,'confirmed');
  if(!account){await wait(800);continue}
  assert(account.owner.equals(programId)&&account.data.length===656);
  if(account.data[0]===3){
   const final=await base.getAccountInfo(o.match,'finalized');
   assert(final?.owner.equals(programId)&&final.data.equals(account.data),'void pending');
   record.final={winner:'void',match:record.match};await persist();return record;
  }
  if(account.data[0]===4){
   const clock=await base.getAccountInfo(SYSVAR_CLOCK_PUBKEY,'confirmed');
   if(clock.data.readBigInt64LE(32)>=account.data.readBigUInt64LE(72)+120n){
    await send(base,player,[new TransactionInstruction({programId,data:Buffer.from([6,0]),keys:[
     {pubkey:o.match,isSigner:false,isWritable:true},{pubkey:SYSVAR_CLOCK_PUBKEY,isSigner:false,isWritable:false}]})],'expire draw');
   }
   await wait(800);continue;
  }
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
 await send(base,player,[delegateDerived(programId,o.player,nonce,validator)],'delegate');
 const {plan:buildPlan}=require('./draw_client.cjs');
 const {checkDelegation}=require('./keeper.cjs');
 const {createCommitAndUndelegateInstruction,delegationRecordPdaFromDelegatedAccount}=require('@magicblock-labs/ephemeral-rollups-sdk');
 await checkDelegation(base,o.match,validator,656);
 if(!record.receipts.some(r=>r.stage==="schedule")){
  const {context,value}=await er.getAccountInfoAndContext(SYSVAR_CLOCK_PUBKEY,'confirmed');
  record.anchor=String(scheduleAnchor(context.slot,Number(value.data.readBigInt64LE(32)),record.start,BigInt(intervalSlots)));
 }
 Object.assign(o,{currentSlot:BigInt(record.anchor),intervalSlots:BigInt(intervalSlots),iterations:106n,feeLimit:BigInt(feeLimit),budget:BigInt(budget)});
 const plan=record.receipts.some(r=>r.stage==='schedule')?buildPlan(o,entropy):await enter(base,er,o,nonce,entropy);
 record.crank=String(plan.crank);
 record.tape??={start:record.start,snapshots:[]};
 await persist();
 await send(er,operator,[plan.create],'schedule');
 const selected=select(entropy).map(f=>catalog.indexOf(f));
 const read=async()=>{
  const m=await er.getAccountInfo(o.match,'confirmed');
  assert(m?.owner.equals(programId)&&!m.executable&&m.data.length===656&&
   m.data.subarray(8,40).equals(strategy.toBuffer())&&m.data.subarray(40,72).equals(o.player.toBuffer())&&
   m.data.readBigUInt64LE(72)===o.start&&m.data.subarray(584,616).equals(plan.crank.toBuffer())&&
   m.data.subarray(616,648).equals(entropy),'mismatched rollup match');
  return m.data;
 };
 const tape=record.tape.snapshots;
 const initialState=await read();
 for(let i=tape.length;initialState[0]!==3&&i<7;i++){
  const due=record.start+15*i;
  assert(due<=Date.now()/1000+130,'unexpected clock');
  await wait(Math.max(0,due*1000-Date.now()-250));
  const candidates=record.candidates??=[];
  for(let attempts=0;attempts<40;attempts++){
   const {context,value:[clock,match,...accounts]}=await er.getMultipleAccountsInfoAndContext([SYSVAR_CLOCK_PUBKEY,o.match,...feeds],'confirmed');
   assert(match?.owner.equals(programId)&&match.data.length===656);
   if(match.data[0]===3)break;
   const row=snapshot({context,value:[clock,...accounts]});
   const quotes=r=>selected.map(j=>decode(r.accounts[j],j,r.now,feeds));
   if(row.now>=due&&row.now<=due+5&&candidates.length<40&&quotes(row).every(q=>q.ts===due)){
    candidates.push(row);await persist();
   }
   if(match.data[1]>i){
    const audit=observationAudit(match.data,i,candidates,quotes,record.start);
    record.observations??={};
    record.observations[i]={audit,rows:candidates};
    const chosen=candidates.find(r=>matchesCheckpoint(match.data,i,quotes(r),record.start));
    assert(chosen,'missing independent evidence for stored checkpoint');
    tape.push(chosen);delete record.candidates;await persist();break;
   }
   await wait(160);
  }
  if(tape.length===i)break;
 }
 const bytes=await read();
 let finished;
 if(bytes[0]===3&&bytes[1]<=6&&bytes[2]===0){
  finished={cancel:plan.cancel,commit:createCommitAndUndelegateInstruction(o.authority,[o.match]),async confirm(){
   const {value:[m,d],context}=await base.getMultipleAccountsInfoAndContext([o.match,delegationRecordPdaFromDelegatedAccount(o.match)],'finalized');
   assert(!d&&m?.owner.equals(programId)&&bytes.equals(m.data),'return pending');
   return {slot:context.slot,winner:'void',missed:bytes[1]};
  }};
 }else{
  assert(bytes[0]===2&&tape.length===7,'match incomplete, resume the original journal');
  finished=await exit(base,er,o,nonce,entropy,record.tape);
 }
 record.terminal=hash(bytes);await persist();
 await send(er,operator,[finished.cancel],'cancel schedule');
 await send(er,operator,[finished.commit],'return');
 for(let i=0;i<20;i++){
  await wait(1800);
  try{record.final=await finished.confirm();break}
  catch(e){if(!e.message.includes('return pending'))throw e}
 }
 assert(record.final,'return pending, inspect receipt');
 await persist();return record;
}
module.exports={runSupervised,runJournal,verifyRegion,prepare,duel,verifyProgram,signAndSend,snapshot};
