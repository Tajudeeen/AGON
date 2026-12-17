// Check consistency of the exported LiteSVM fixture. These are local snapshots,
// not RPC proofs of execution or signatures on a public network.
const assert = require('node:assert/strict');
const {PublicKey}=require('@solana/web3.js');
const {inspect}=require('./titles.cjs');
const {expectedAccount}=require('./settlement.cjs');

function review(fixture,raw=require('./raw.json')){
  const {program,strategy,title,immutable,history,matches}=fixture;
  const pid=new PublicKey(program);
  const account=(hex,length)=>{
    assert(typeof hex==='string'&&hex.length===length*2&&/^[0-9a-f]+$/.test(hex),'account encoding');
    return {owner:pid,executable:false,data:Buffer.from(hex,'hex')};
  };
  assert.equal(history.length,5);
  const timeline=history.map((hex,i)=>{
    const entry=inspect(pid,new PublicKey(strategy),new PublicKey(title),account(immutable,72),account(hex,80));
    assert.equal(entry.revision,BigInt(i),'revision order');
    return {...entry,creator:String(entry.creator),holder:String(entry.holder),revision:i};
  });
  const [a,b,b2,c,c2]=timeline;
  assert.equal(a.creator,a.holder);
  assert.equal(b.holder,b2.holder);
  assert.equal(c.holder,c2.holder);
  assert.deepEqual(timeline.map(e=>e.crest),['Wolf','Wolf','Owl','Owl','Stag']);
  assert.equal(matches.length,2);
  const identities=[program,strategy,title,a.holder,b.holder,c.holder];
  const rounds=matches.map(({address,shift,bytes},i)=>{
    assert.equal(shift,i*86400);
    const actual=account(bytes,584).data;
    const challenger=new PublicKey(actual.subarray(40,72)).toBase58();
    identities.push(new PublicKey(address).toBase58(),challenger);
    const opening={strategy,challenger,start:raw.start,
      rules:[a.rules,JSON.parse(raw.challenger.message).rules]};
    const {expected,audit}=expectedAccount(raw,opening);
    // Same recorded prices. Move only the VM clock and five final feed timestamps.
    for(const pos of [72,504,512,520,528,536])
      expected.writeBigUInt64LE(expected.readBigUInt64LE(pos)+BigInt(shift),pos);
    assert(actual.equals(expected),'match bytes');
    return {challenger,address,winner:audit.winner,shift};
  });
  assert.equal(new Set(identities).size,identities.length,'duplicate role in fixture');
  return {strategy,title,timeline,rounds};
}
module.exports={review};
if(require.main===module)console.log(review(require('./local-titles.json')));
