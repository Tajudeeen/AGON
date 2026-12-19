// Recompute local results from untrusted raw observations. This cannot authenticate RPC origin.
const assert=require('node:assert/strict');
const {decode}=require('./feeds.cjs');
const {score}=require('./verify.cjs');
const {validate}=require('../program/client.cjs');
function verify(tape){
 const {rules,samples,region,format}=tape;
 assert.equal(format,'AGON-forward-1');
 assert(['eu','as'].includes(region)&&rules.length===2&&samples.length===7);
 rules.forEach(validate);
 let previous;
 const prices=samples.map((row,i)=>{
  const {accounts,now,slot}=row;
  assert(Number.isSafeInteger(slot)&&slot>(previous?.slot||0)&&accounts.length===6);
  const clock=Buffer.from(accounts[0].data[0],'base64');
  assert(accounts[0].owner==='Sysvar1111111111111111111111111111111111111'&&clock.length===40);
  assert([BigInt(slot),BigInt(slot)+1n].includes(clock.readBigUInt64LE(0)));
  assert.equal(BigInt(now),clock.readBigInt64LE(32));
  assert(Math.abs(now-samples[0].now-i*15)<=3);
  const quotes=accounts.slice(1).map((a,j)=>{
   const {ts,p}=decode(a,j,now);
   assert(now-ts<=2&&ts===row.stamps[j]&&p===row.prices[j]);
   const value=BigInt(p);
   if(previous){
    const old=BigInt(previous.prices[j]);
    assert(ts>previous.stamps[j]&&value<=old*2n&&old<=value*2n);
   }
   return value;
  });
  previous=row;
  return quotes;
 });
 const sides=rules.map(r=>score(r,prices));
 return {localReplayOnly:true,region,start:samples[0].now,elapsed:samples[6].now-samples[0].now,sides};
}
if(require.main===module)console.log(JSON.stringify(verify(JSON.parse(require('fs').readFileSync(process.argv[2]))),null,2));
module.exports={verify};
