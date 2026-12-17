const test=require("node:test");
const assert=require("node:assert/strict");
const {PublicKey,SYSVAR_CLOCK_PUBKEY}=require("@solana/web3.js");
const {schedule}=require("../program/pulse.cjs");
const {addresses}=require("../devnet/feeds.cjs");
const input={programId:new PublicKey(Buffer.alloc(32,1)),match:new PublicKey(Buffer.alloc(32,2)),
  currentSlot:1200n,intervalSlots:100n,iterations:96n,feeLimit:5000n,budget:480000n};

test("recurring tick keeps one payload and only the match writable",()=>{
  const a=schedule(input),b=schedule({...input,currentSlot:99000n});
  assert.equal(a.firstSlot,1300n);
  assert.equal(a.maximumFees,480000n);
  assert.deepEqual(a.instruction,b.instruction);
  assert.deepEqual([...a.instruction.data],[3,1]);
  const keys=a.instruction.keys;
  assert.deepEqual(keys.map(k=>k.pubkey),[input.match,SYSVAR_CLOCK_PUBKEY,...addresses]);
  assert.deepEqual(keys.filter(k=>k.isWritable).map(k=>k.pubkey),[input.match]);
  assert(!keys.some(k=>k.isSigner));
});
test("reject unlimited, underfunded, invalid and overflowing schedules",()=>{
  for(const overrides of [{iterations:0n},{iterations:107n},{intervalSlots:0n},
    {currentSlot:2n**64n-1n},{budget:479999n},{feeLimit:0n},{iterations:96}])
    assert.throws(()=>schedule({...input,...overrides}));
});
