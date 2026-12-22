const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

// One operator process per journal. Never store a key or signed transaction.
async function withJournal(file,work){
 const lock=file+'.lock';
 const fd=fs.openSync(lock,'wx',0o600);
 try{
  const previous=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null;
  let address=previous?.match;
  const save=async record=>{
   assert(record.match&&(!address||address===record.match),'journal already bound');
   address=record.match;
   const tmp=file+'.tmp';
   const out=fs.openSync(tmp,'w',0o600);
   try{
    fs.writeFileSync(out,JSON.stringify(record,(_,v)=>typeof v==='bigint'?String(v):v));
    fs.fsyncSync(out);
   }finally{fs.closeSync(out)}
   fs.renameSync(tmp,file);
   const dir=fs.openSync(path.dirname(file),'r');
   try{fs.fsyncSync(dir)}finally{fs.closeSync(dir)}
  };
  return await work({previous,save});
 }finally{fs.closeSync(fd);fs.unlinkSync(lock)}
}
async function once(connection,record,stage,send){
 const receipts=record.receipts.filter(r=>r.stage===stage);
 const prior=receipts.at(-1);
 if(prior){
  const {value:[s]}=await connection.getSignatureStatuses([prior.signature],{searchTransactionHistory:true});
  if(!s||!['confirmed','finalized'].includes(s.confirmationStatus))
   throw Error(stage+' unresolved. Inspect '+prior.signature+' before any retry');
  if(!s.err)return prior.signature;
  assert(s.confirmationStatus==='finalized'&&receipts.length<2,stage+' retry unavailable');
 }
 return send();
}
// A candidate RPC read is evidence only if all five prices agree with the
// write-once checkpoint. Never use a later price to replace a missed read.
function matchesCheckpoint(bytes,i,quotes,start){
 assert(Buffer.isBuffer(bytes)&&bytes.length===656&&i>=0&&i<7&&Number.isInteger(i));
 assert([1,2].includes(bytes[0])&&bytes[1]>i&&bytes[1]<=7,'checkpoint unavailable');
 return quotes.length===5&&quotes.every(({p,ts},j)=>ts===start+i*15&&
   BigInt(p)===bytes.readBigUInt64LE(224+40*i+8*j));
}
function scheduleAnchor(slot,now,start,interval){
 assert(Number.isSafeInteger(slot)&&slot>0&&Number.isSafeInteger(now)&&Number.isSafeInteger(start));
 const delay=start-now;
 assert(delay>=2&&delay<=40&&interval>0n,'insufficient setup time or clock skew');
 // interval is the measured slots per second. Start two seconds early.
 return BigInt(slot)+BigInt(Math.max(0,delay-3))*interval;
}
module.exports={withJournal,once,matchesCheckpoint,scheduleAnchor};

// Audit the earliest retained observation without selecting a quote by winner.
// The on-chain state must still be returned even if observations disagree.
function observationAudit(bytes,i,rows,decode,start){
 assert(rows.length>0&&rows.length<=40,'missing observations');
 const due=start+i*15;
 const seen=rows.map(row=>{
  assert(Number.isSafeInteger(row.slot)&&row.slot>0&&Number.isSafeInteger(row.now)&&
    row.now>=due&&row.now<=due+5,'invalid observation time');
  const quotes=decode(row);
  assert(quotes.length===5&&quotes.every(q=>q.ts===due&&BigInt(q.p)>0n),'wrong observation');
  return {slot:row.slot,prices:quotes.map(q=>String(q.p)).join(','),matches:matchesCheckpoint(bytes,i,quotes,start)};
 }).sort((a,b)=>a.slot-b.slot);
 const variants=new Set(seen.map(s=>s.prices)).size;
 assert(seen.some(s=>s.matches),'missing independent evidence for stored checkpoint');
 return {firstSlot:seen[0].slot,reads:seen.length,variants,firstMatches:seen[0].matches,
   status:variants===1?'consistent':'disputed'};
}

// Resume only the existing journal. Unknown signatures and validation errors
// are never retried here. A fresh opening requires a new explicit invocation.
async function supervise(work,read,wait){
 for(let retry=0;;retry++){
  try{return await work()}
  catch(e){
   const temporary=['ECONNRESET','ETIMEDOUT','EAI_AGAIN','UND_ERR_CONNECT_TIMEOUT'].includes(e.cause?.code??e.code);
   if(!temporary||retry>=3)throw e;
   const previous=read();
   if(!previous?.match||!previous.receipts?.length)throw e;
   await wait(250*2**retry);
  }
 }
}
module.exports.observationAudit=observationAudit;
module.exports.supervise=supervise;
