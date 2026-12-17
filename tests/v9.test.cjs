const test=require('node:test');
const assert=require('node:assert/strict');
const {PublicKey}=require('@solana/web3.js');
const {programId,discover}=require('../program/v9.cjs');
test('V9 discovery verifies both title links and separates creator from holder',async()=>{
 const [strategy,title,creator,holder]=Array.from({length:4},()=>PublicKey.unique());
 const s=Buffer.alloc(72),t=Buffer.alloc(80);
 s.set([2,7,12,1]);s.set(creator.toBuffer(),8);s.set(title.toBuffer(),40);
 t.set([1,2]);t.set(strategy.toBuffer(),8);t.set(holder.toBuffer(),40);
 const account=data=>({data,owner:programId,executable:false});
 const rpc={getProgramAccounts:async()=>[{pubkey:strategy,account:account(s)}],
   getMultipleAccountsInfoAndContext:async(keys,commitment)=>{
     assert.equal(commitment,'finalized');assert.deepEqual(keys,[strategy,title]);
     return {value:[account(s),account(t)],context:{slot:123}};
   }};
 const [row]=await discover(rpc);
 assert(row.creator.equals(creator)&&row.holder.equals(holder));
 t[8]^=1;
 await assert.rejects(discover(rpc),/title mismatch/);
});
