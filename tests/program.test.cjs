const test = require('node:test');
const assert = require('node:assert/strict');
const {Keypair,SystemInstruction} = require('@solana/web3.js');
const {publish,challenge,checkpoint,result}=require('../program/client.cjs');
const {addresses}=require('../devnet/feeds.cjs');
const [pid,a,s,b,m]=Array.from({length:5},()=>Keypair.generate().publicKey);
test('challenge signs without creator and reads immutable strategy',()=>{
 const [create,ix]=publish(pid,a,s,[7,12,1],1000000);
 assert.equal(SystemInstruction.decodeCreateAccount(create).space,64);
 assert.deepEqual([...ix.data],[0,7,12,1]);
 const [allocate,open]=challenge(pid,b,s,m,[21,8,1],8000000);
 assert.equal(SystemInstruction.decodeCreateAccount(allocate).space,584);
 assert.deepEqual(open.keys.filter(x=>x.isSigner).map(x=>x.pubkey),[m,b]);
 assert.equal(open.keys[1].isWritable,false);
 assert.deepEqual(checkpoint(pid,m,2).keys.slice(2).map(k=>k.pubkey),addresses);
 assert.throws(()=>checkpoint(pid,m,7));
 assert.throws(()=>publish(pid,a,s,[1,4,10],1000000));
});
test('client refuses incomplete, wrong owner and inconsistent outcomes',()=>{
 const data=Buffer.alloc(584);
 const read=()=>result({owner:pid,data},pid);
 assert.throws(read);
 data[0]=3;assert.throws(read,/void/);
 data.set([2,7,0]);data.writeBigUInt64LE(123n,80);
 assert.throws(read,/inconsistent/);
 data[2]=1;
 assert.equal(read().winner,'defender');
 assert.throws(()=>result({owner:a,data},pid));
});
