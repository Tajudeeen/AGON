const {test}=require('node:test');
const assert=require('node:assert/strict');
const {PublicKey}=require('@solana/web3.js');
const {review}=require('../program/title_review.cjs');
const fixture=require('../program/local-titles.json');
const {transfer,setCrest,inspect,open}=require('../program/titles.cjs');
const {timeline,rounds}=review(fixture);
const [pid,s,t,h,r]=[fixture.program,fixture.strategy,fixture.title,timeline[0].holder,timeline[1].holder].map(k=>new PublicKey(k));

test('title fixture preserves the creator and both complete settlement accounts',()=>{
  assert.equal(timeline.length,5);
  assert(timeline.every(x=>x.creator===timeline[0].creator));
  assert.notEqual(timeline[4].holder,timeline[0].creator);
  assert.equal(rounds[1].shift,86400);
  assert.notEqual(rounds[0].challenger,rounds[1].challenger);
});
test('transfers require two signers and a current revision, while opening only reads title state',()=>{
  const ix=transfer(pid,s,t,h,9n,r);
  assert.deepEqual(ix.keys.filter(k=>k.isSigner).map(k=>k.pubkey),[h,r]);
  assert.equal(ix.data.readBigUInt64LE(2),9n);
  assert.throws(()=>transfer(pid,s,t,h,0n,h),/duplicate/);
  assert.throws(()=>transfer(pid,s,t,h,-1n,r),/revision/);
  assert.throws(()=>setCrest(pid,s,t,h,0n,4),/crest/);
  const [,duel]=open(pid,new PublicKey(rounds[0].challenger),s,t,new PublicKey(rounds[0].address),[21,8,1],1000);
  for(const key of [s,t]){
    const m=duel.keys.find(k=>k.pubkey.equals(key));
    assert(!m.isWritable&&!m.isSigner);
  }
});
test('mismatched accounts, swapped revisions, edited scores and mislabelled VM time fail review',()=>{
  const account=data=>({data:Buffer.from(data,'hex'),owner:pid,executable:false});
  const a=account(fixture.immutable),b=account(fixture.history[0]);
  assert.throws(()=>inspect(pid,s,r,a,b),/mismatch/);
  assert.throws(()=>inspect(pid,s,t,a,{...b,owner:r}),/unexpected/);
  assert.throws(()=>inspect(pid,s,t,a,{...b,executable:true}),/unexpected/);
  for(const change of [
    f=>f.history.reverse(),
    f=>f.matches[1].shift=0,
    f=>f.matches[1].bytes='ff'+f.matches[1].bytes.slice(2),
    f=>f.matches[1].address=f.matches[0].address,
  ]){
    const copy=structuredClone(fixture);
    change(copy);
    assert.throws(()=>review(copy));
  }
});
