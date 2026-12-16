const test=require("node:test");
const assert=require("node:assert/strict");
const {PublicKey}=require("@solana/web3.js");
const {catalog,registry,simulateDraw}=require("../program/draw.cjs");
const address=n=>new PublicKey(Buffer.alloc(32,n)).toString();
const make=()=>({match:address(2),strategy:address(3),creator:address(4),
  challenger:address(5),rules:[[7,12,1],[21,8,1]],nonce:"01".repeat(32),slot:100,now:1000});
function callback(request,n=0){
  const randomness=Buffer.alloc(32);
  randomness.writeUInt32LE(n);
  return {signer:request.identity,isSigner:true,match:request.commitment.match,
    id:request.id,now:1004,randomness};
}
function draw(n=0){
  const r=registry(address(1));
  return r.consume(callback(r.open(make()),n));
}

test("lock freezes the rule order and feed list before the request",()=>{
  const r=registry(address(1)),input=make(),request=r.open(input);
  input.rules[0].reverse();
  assert.deepEqual(request.commitment.rules[0],[7,12,1]);
  assert.throws(()=>catalog.reverse());
  assert.notEqual(registry(address(1)).open(input).id,request.id);
  assert.notEqual(registry(address(1)).open({...make(),slot:101}).callerSeed,request.callerSeed);
  assert.throws(()=>r.open({...input,nonce:"02".repeat(32)}),/already/);
  assert.throws(()=>registry(address(1)).open({...make(),creator:address(5)}),/self/);
  assert.throws(()=>registry(address(1)).open({...make(),rules:[[1,2,3],[7,12,1]]}),/rules/);
});

test("wrong, malformed, duplicate and late callbacks cannot redraw a basket",()=>{
  const r=registry(address(1)),a=r.open(make()),b=r.open({...make(),match:address(6)});
  const cb=callback(a);
  assert.throws(()=>r.consume({...cb,match:b.commitment.match}),/mismatch/);
  assert.throws(()=>r.consume({...cb,isSigner:false}),/signer/);
  assert.throws(()=>r.consume({...cb,signer:address(7)}),/signer/);
  assert.throws(()=>r.consume({...cb,randomness:Buffer.alloc(31)}),/32 bytes/);
  assert.deepEqual(r.consume(cb),draw());
  assert.throws(()=>r.consume(callback(a,1)),/closed/);
  assert.throws(()=>r.consume({...callback(b),now:1120}),/expired/);
  assert.throws(()=>r.consume(callback(b)),/closed/);
});

test("deterministic samples cover every five-of-eight subset without replacement",()=>{
  const sets=new Set();
  for(let i=0;i<1024;i++){
    const symbols=draw(i).basket.map(a=>a.symbol);
    assert.equal(new Set(symbols).size,5);
    sets.add(symbols.sort().join(","));
  }
  assert.equal(sets.size,56);
});

test("every candidate feed passes the recorded seven-checkpoint replay",()=>{
  const record=require("../devnet/basket.json");
  const covered=new Set();
  for(let i=0;i<32;i++){
    const selected=draw(i);
    const replay=simulateDraw(selected,record);
    for(const asset of selected.basket)covered.add(asset.symbol);
    assert.equal(replay.sides.length,2);
    assert(replay.sides.every(s=>s.steps.length===5));
  }
  assert.equal(covered.size,8);
});

test("a bad sample invalidates the draw instead of selecting a replacement",()=>{
  const record=require("../devnet/basket.json");
  const selected=draw();
  const index=catalog.indexOf(selected.basket[0]);
  const mutate=change=>{
    const copy=structuredClone(record);
    change(copy.snapshots[3]);
    return simulateDraw(selected,copy);
  };
  assert.throws(()=>mutate(row=>row.accounts.pop()),/checkpoint/);
  assert.throws(()=>mutate(row=>row.now+=6),/checkpoint/);
  assert.throws(()=>mutate(row=>row.accounts[index]=row.accounts[(index+1)%8]),/feed ID/);
  assert.throws(()=>mutate(row=>row.accounts[index]=record.snapshots[0].accounts[index]),/age/);
});
