// Read-only. A pair of public account checks cannot prove the creator's physical absence.
const {Connection,PublicKey}=require('@solana/web3.js');
const assert=require('node:assert/strict');
const {programId}=require('../program/v9.cjs');
const {deriveMatch}=require('../program/pda.cjs');
const {finishDraw}=require('../program/draw_exit.cjs');
const {inspect}=require('../program/titles.cjs');
const {createHash}=require('node:crypto');
const pk=x=>new PublicKey(x);
function distinct(a,b){
 assert(a.strategy===b.strategy&&a.strategyHash===b.strategyHash&&a.creator===b.creator,'strategy changed');
 assert(a.match!==b.match&&new Set([a.creator,a.player,b.player]).size===3,'need different challengers');
 assert(Number.isSafeInteger(a.start)&&Number.isSafeInteger(b.start)&&b.start-a.start>=86400,'less than one day');
}
async function verify(base,record){
 const {nonce,player,strategy,match,operator,tape,entropy,defense,rules}=record;
 const key=pk(strategy),address=pk(match);
 assert(deriveMatch(programId,pk(player),Buffer.from(nonce,'hex')).match.equals(address),'wrong match seed');
 const strategyAccount=await base.getAccountInfo(key,'finalized');
 assert(strategyAccount?.owner.equals(programId),'missing strategy');
 const title=pk(strategyAccount.data.subarray(40,72));
 const {context,value:[s,t,m]}=await base.getMultipleAccountsInfoAndContext([key,title,address],'finalized');
 const identity=inspect(programId,key,title,s,t);
 assert.equal(String(identity.creator),record.creator);
 assert.deepEqual(identity.rules,defense);
 assert.equal(createHash('sha256').update(s.data).digest('hex'),record.strategyHash);
 assert(m?.owner.equals(programId)&&m.data.length===656&&m.data[0]===2,'no finalized settlement');
 const start=m.data.readBigUInt64LE(72);
 assert.equal(Number(start),record.start);
 const o={programId,player:pk(player),strategy:key,title,match:address,start,defense,rules,
  sponsor:pk(operator),authority:pk(operator),cranker:pk(operator),
  currentSlot:1n,intervalSlots:1n,iterations:1n,feeLimit:1n,budget:1n};
 const {outcome}=finishDraw(o,{...m,address},Buffer.from(entropy,'hex'),tape);
 // Keep old records replayable, but never silently treat missing reads as clean.
 const {catalog}=require('../program/draw.cjs');
 const {select}=require('../program/draw_client.cjs');
 const {decode}=require('./feeds.cjs');
 const {observationAudit}=require('../program/recovery.cjs');
 const feeds=catalog.map(x=>pk(x.address));
 const indices=select(Buffer.from(entropy,'hex')).map(x=>catalog.indexOf(x));
 const observations=Array.from({length:7},(_,i)=>{
  const rows=record.observations?.[i]?.rows;
  if(!rows)return {status:'missing'};
  return observationAudit(m.data,i,rows,r=>indices.map(j=>decode(r.accounts[j],j,r.now,feeds)),Number(start));
 });
 const request=record.receipts.find(x=>x.stage==='request draw');
 const tx=await base.getParsedTransaction(request.signature,{commitment:'finalized',maxSupportedTransactionVersion:0});
 assert(tx?.meta&&tx.meta.err===null,'missing opening');
 const msg=tx.transaction.message;
 const signers=msg.accountKeys.filter(a=>a.signer).map(a=>String(a.pubkey));
 assert.deepEqual(signers,[player]);
 const ix=msg.instructions.find(i=>i.programId.equals(programId)&&i.accounts?.[0].equals(address));
 assert(ix&&ix.accounts[1].equals(key)&&ix.accounts[2].equals(pk(player))&&require('bs58').decode(ix.data)[0]===7,'unrelated opening');
 return {observations,match,opening:request.signature,slot:context.slot,winner:outcome.winner,balances:outcome.sides.map(s=>s.final)};
}
async function main(){
 const base=new Connection(process.env.AGON_DEVNET_RPC||'https://api.devnet.solana.com','finalized');
 assert.equal(await base.getGenesisHash(),'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG');
 const records=process.argv.slice(2).map(file=>JSON.parse(require('node:fs').readFileSync(file)));
 assert.equal(records.length,2);distinct(...records);
 const results=[];
 for(const r of records)results.push(await verify(base,r));
 console.log(JSON.stringify(results,null,2));
 assert(results.every(r=>r.observations.every(o=>o.status==='consistent')),'missing or disputed observations');
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={verify,distinct};
