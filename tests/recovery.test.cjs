const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {withJournal,once,matchesCheckpoint,scheduleAnchor}=require('../program/recovery.cjs');
test('same-second substitutes rejected against the stored checkpoint',()=>{
 const b=Buffer.alloc(656);b.set([2,7]);
 for(let i=0;i<7;i++){
  const q=Array.from({length:5},(_,j)=>({p:5000+j,ts:100+i*15}));
  q.forEach(({p},j)=>b.writeBigUInt64LE(BigInt(p),224+40*i+8*j));
  assert(matchesCheckpoint(b,i,q,100));q[2].p++;assert(!matchesCheckpoint(b,i,q,100));
  q[2].p--;q[2].ts++;assert(!matchesCheckpoint(b,i,q,100));
 }
 b[0]=3;assert.throws(()=>matchesCheckpoint(b,0,[],100));
});
test('106 one-second ticks cover the last checkpoint and grace after setup',()=>{
 const anchor=scheduleAnchor(1000,200,230,100n);
 assert.equal(anchor+100n,3800n);assert(anchor+10600n>=13500n);
 assert.throws(()=>scheduleAnchor(1000,230,230,100n));
});
test('journal survives interruption, refuses overlap and another address',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'agon-')),file=path.join(dir,'match');
 try{
  await assert.rejects(withJournal(file,async({save})=>{
   await save({match:'a',start:10n});
   await assert.rejects(withJournal(file,()=>{}),/EEXIST/);throw Error('stopped');
  }),/stopped/);
  await withJournal(file,async({previous,save})=>{
   assert.deepEqual(previous,{match:'a',start:'10'});await assert.rejects(save({match:'b'}));
  });
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
test('only a finalized failure permits one additional attempt',async()=>{
 let sends=0,state=null;
 const c={getSignatureStatuses:async()=>({value:[state]})};
 const receipt={stage:'delegate',signature:'first'},r={receipts:[receipt]};
 const act=()=>once(c,r,'delegate',()=>++sends);
 await assert.rejects(act(),/unresolved/);
 state={confirmationStatus:'confirmed',err:null};assert.equal(await act(),'first');
 state.err={failed:true};await assert.rejects(act());assert.equal(sends,0);
 state.confirmationStatus='finalized';await act();r.receipts.push({...receipt,signature:'second'});
 await assert.rejects(act());assert.equal(sends,1);
});
const {observationAudit,supervise}=require('../program/recovery.cjs');
test('the earliest retained slot is audited even if a later price agrees with settlement',()=>{
 const b=Buffer.alloc(656);b.set([2,7]);
 const row=(slot,p)=>({slot,now:101,quotes:Array.from({length:5},()=>({ts:100,p}))});
 for(let j=0;j<5;j++)b.writeBigUInt64LE(10n,224+j*8);
 const audit=rows=>observationAudit(b,0,rows,r=>r.quotes,100);
 assert.deepEqual(audit([row(3,10),row(1,9)]),{firstSlot:1,reads:2,variants:2,firstMatches:false,status:'disputed'});
 assert.equal(audit([row(3,10),row(2,10)]).status,'consistent');
 assert.throws(()=>audit([row(1,9)]),/missing independent/);
 assert.throws(()=>audit([{...row(1,10),now:106}]),/invalid observation/);
});
test('bounded transport recovery requires saved receipts and stops on uncertainty',async()=>{
 const state=()=>({match:'A',receipts:[{signature:'s'}]});
 const pauses=[],wait=n=>pauses.push(n);
 const lost=()=>{throw Object.assign(Error('offline'),{code:'ECONNRESET'})};
 await assert.rejects(supervise(lost,()=>null,wait),/offline/);
 await assert.rejects(supervise(()=>{throw Error('unresolved')},state,wait),/unresolved/);
 assert.equal(pauses.length,0);
 let n=0;
 assert.equal(await supervise(()=>++n===2?'returned':lost(),state,wait),'returned');
 await assert.rejects(supervise(lost,state,wait),/offline/);
 assert.deepEqual(pauses,[250,250,500,1000]);
});
