const test=require('node:test');
const assert=require('node:assert/strict');
const {prepare,verifyProgram,signAndSend}=require('../program/live.cjs');
const {programId}=require('../program/v9.cjs');
const {PublicKey,Keypair,SystemProgram}=require('@solana/web3.js');
const loader=new PublicKey('BPFLoaderUpgradeab1e11111111111111111111111');
const [address]=PublicKey.findProgramAddressSync([programId.toBuffer()],loader);
function binary(version){
 const p=Buffer.alloc(36);p[0]=2;p.set(address.toBytes(),4);
 const d=Buffer.concat([Buffer.alloc(45),require('fs').readFileSync(__dirname+'/../deploy/releases/agon-'+version+'.so')]);d[0]=3;
 return [{data:p,owner:loader,executable:true},{data:d,owner:loader,executable:false}];
}
test('refuse a V9 or modified executable before opening',()=>{
 verifyProgram(...binary('v10'));
 assert.throws(()=>verifyProgram(...binary('v9')));
 const pair=binary('v10');pair[1].data[890]^=1;
 assert.throws(()=>verifyProgram(...pair));
});
test('V10 opening binds the title, fresh feed data, participant and one nonce',async()=>{
 const [player,strategy,title,creator,operator,validator]=Array.from({length:6},()=>Keypair.generate().publicKey);
 const input={player,strategy,title,validator,sponsor:operator,authority:operator,cranker:operator,rules:[21,8,1]};
 const s=Buffer.alloc(72),t=Buffer.alloc(80);
 s.set([2,7,12,1]);s.set(creator.toBytes(),8);s.set(title.toBytes(),40);
 t[0]=1;t.set(strategy.toBytes(),8);t.set(creator.toBytes(),40);
 const pair=[s,t].map(data=>({data,owner:programId,executable:false}));
 const base={getGenesisHash:async()=>'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',
  getMultipleAccountsInfoAndContext:async()=>({context:{slot:80},value:[...binary('v10'),...pair,null]}),
  getMinimumBalanceForRentExemption:async()=>5500000};
 const row=require('../devnet/basket-v10.json').snapshots[0];
 const accounts=[row.clock,...row.accounts].map(a=>({...a,data:Buffer.from(a.data[0],'base64')}));
 const er={getMultipleAccountsInfoAndContext:async keys=>({context:{slot:row.slot},
   value:keys.length===3?[...binary('v10'),{executable:true}]:accounts})};
 const plan=await prepare(base,er,input);
 assert.equal(plan.ix.data.length,77);
 assert.equal(String(plan.ix.keys[0].pubkey),plan.record.match);
 assert(plan.ix.data.subarray(36,68).equals(plan.nonce));
 await assert.rejects(prepare(base,er,{...input,player:creator}),/independent/);
 accounts[1].data[89]^=1;
 await assert.rejects(prepare(base,er,input),/layout/);
});
test('receipt saved before send, dropped acknowledgement cannot auto-resign and message edits stop broadcast',async()=>{
 const k=Keypair.generate(),events=[];
 const signer={publicKey:k.publicKey,signTransaction:async tx=>{tx.sign(k);return tx}};
 const ix=SystemProgram.transfer({fromPubkey:k.publicKey,toPubkey:PublicKey.unique(),lamports:1});
 const conn={getLatestBlockhash:async()=>({blockhash:String(PublicKey.unique()),lastValidBlockHeight:4}),
  sendRawTransaction:async()=>{events.push('send');throw Error('offline')}};
 const call=()=>signAndSend(conn,signer,[ix],'test',async r=>{assert(r.signature);events.push('save')});
 await assert.rejects(call(),/offline/);
 signer.signTransaction=async tx=>{tx.recentBlockhash=String(PublicKey.unique());tx.sign(k);return tx};
 await assert.rejects(call(),/changed/);
 assert.deepEqual(events,['save','send']);
});
test('cross-day gate rejects one wallet, changed rules or early rematch',()=>{
 const {distinct}=require('../devnet/cross-day.cjs');
 const first={strategy:'S',strategyHash:'hash',creator:'A',match:'1',player:'B',start:1000};
 const later={...first,player:'C',match:'2',start:87400};
 distinct(first,later);
 for(const change of [{match:'1'},{player:'A'},{player:'B'},{start:87399},{strategyHash:'other'}])
  assert.throws(()=>distinct(first,{...later,...change}));
});
test('regional Loader V4 mirror must match both the pinned binary and program data',()=>{
 const {verifyRegion}=require('../program/live.cjs');
 const [,d]=binary('v10');
 const p={executable:true,owner:new PublicKey('LoaderV411111111111111111111111111111111111'),data:Buffer.from(d.data.subarray(45))};
 verifyRegion(p,d);
 assert.throws(()=>verifyProgram(p,d));
 assert.throws(()=>verifyRegion(p,binary('v9')[1]));
 p.data[30]^=1;
 assert.throws(()=>verifyRegion(p,d));
});
