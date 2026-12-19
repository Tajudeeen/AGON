const assert=require('node:assert/strict');
const test=require('node:test');
const {verify}=require('../devnet/forward.cjs');
const tape=require('../devnet/forward-sample.json');
test('fresh-price practice recomputes scores from all 35 captured readings',()=>{
 const result=verify(tape);
 assert.equal(result.elapsed,90);
 assert.deepEqual(result.sides.map(s=>s.final),['1000326187222','1000269528894']);
});
test('refuse duplicates, swaps, late clocks, malicious rules and false prices',()=>{
 for(const alter of [
   t=>t.samples.splice(2,1),t=>t.samples[3]=t.samples[2],t=>t.samples[4].slot+=10,
   t=>t.samples[2].accounts[2]=t.samples[2].accounts[1],
   t=>t.samples[0].prices[2]='1',t=>t.samples[1].now+=10,t=>t.rules[0]=[0,1,2],
   t=>t.samples[3].accounts[4].owner='wrong',t=>t.samples[4].stamps[2]--
 ]){
  const copy=structuredClone(tape);alter(copy);assert.throws(()=>verify(copy));
 }
});
