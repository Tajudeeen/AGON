// Verify a settled draw against an independently retained callback and feed tape.
// The caller must authenticate the opening, entropy and tape before using this.
const assert=require('node:assert/strict');
const {PublicKey}=require('@solana/web3.js');
const {createCommitAndUndelegateInstruction}=require('@magicblock-labs/ephemeral-rollups-sdk');
const {select,plan,size}=require('./draw_client.cjs');
const {catalog,simulateDraw}=require('./draw.cjs');
const {decode}=require('../devnet/feeds.cjs');
const {portfolio}=require('../devnet/verify.cjs');
const {validate}=require('./client.cjs');

function finishDraw(o,account,entropy,tape){
  assert(o.match.equals(account.address)&&o.programId.equals(account.owner)&&account.executable===false,'wrong account');
  assert(Buffer.isBuffer(entropy)&&entropy.length===32,'callback');
  assert.equal(BigInt(tape.start),o.start);
  const basket=select(entropy),rules=[o.defense,o.rules];
  rules.forEach(validate);
  const outcome=simulateDraw({basket,rules},tape);
  const feeds=catalog.map(x=>new PublicKey(x.address));
  const indices=basket.map(x=>catalog.indexOf(x));
  const prices=tape.snapshots.map((row,i)=>indices.map(j=>{
    const quote=decode(row.accounts[j],j,row.now,feeds);
    assert.equal(quote.ts,tape.start+15*i,'wrong second');
    return BigInt(quote.p);
  }));
  const expected=Buffer.alloc(size);
  expected.set([2,7,['draw','defender','challenger'].indexOf(outcome.winner)]);
  expected.set(o.strategy.toBytes(),8);
  expected.set(o.player.toBytes(),40);
  expected.writeBigUInt64LE(o.start,72);
  prices.flat().forEach((v,i)=>expected.writeBigUInt64LE(v,224+i*8));
  for(let i=0;i<5;i++)expected.writeBigUInt64LE(o.start+90n,504+i*8);
  rules.forEach((list,i)=>{
    const {steps,final,peak,positions,previous}=portfolio(list,prices);
    const pos=80+i*72;
    [BigInt(final),peak,...positions].forEach((v,j)=>expected.writeBigUInt64LE(v,pos+8*j));
    expected.set(list,pos+64);
    expected.set(steps.map(s=>s.rule??255),pos+67);
    if(!i)previous.forEach((v,j)=>expected.writeBigInt64LE(v,544+8*j));
  });
  const {crank,cancel}=plan(o,entropy);
  expected.set(crank.toBytes(),584);
  expected.set(entropy,616);
  expected.set(indices,648);
  assert(expected.equals(Buffer.from(account.data)),'draw settlement mismatch');
  return {outcome,cancel,commit:createCommitAndUndelegateInstruction(o.authority,[o.match])};
}
module.exports={finishDraw};
