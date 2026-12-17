// Read only. No signer or send method.
const w=require('@solana/web3.js');
const api=require('./loader.js')(w);
const assert=require('node:assert/strict');
const payer=new w.PublicKey('H5EK5Kns1kQkjnCHj5R24xYYYdkPb2EVmM9vHbRFrMY1');
const next=process.argv.includes('--v10');
const bytes=require('fs').readFileSync(__dirname+(next?'/releases/agon-v10.so':'/releases/agon-v9.so'));
const hash=b=>require('crypto').createHash('sha256').update(b).digest('hex');
const rpc=new w.Connection(process.argv.slice(2).find(x=>x.startsWith('https://'))||'https://api.devnet.solana.com',{commitment:'confirmed',disableRetryOnRateLimit:true});
(async()=>{
 assert.equal(await rpc.getGenesisHash(),'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG');
 const cfg=await require('./upgrade.js')(w,api,payer,bytes,hash(bytes),1);
 const {context,value:[p,d,b,wallet,vrf,dlp,queue]}=await rpc.getMultipleAccountsInfoAndContext(
   [cfg.program,cfg.data,cfg.buffer,payer,...['Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz','DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh','Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh'].map(k=>new w.PublicKey(k))]);
 assert(p.executable&&p.owner.equals(api.loader)&&d.owner.equals(api.loader)&&p.data.subarray(4).equals(cfg.data.toBuffer()));
 assert(d.data[12]===1&&d.data.subarray(13,45).equals(payer.toBuffer()));
 const old=d.data.subarray(45);
 console.log({slot:context.slot,capacity:old.length,authority:String(payer),balance:wallet.lamports,vrf:vrf?.executable,dlp:dlp?.executable,queue:queue?.owner.toBase58(),buffer:!!b});
 if(hash(old.subarray(0,bytes.length))===hash(bytes)&&!old.subarray(bytes.length).some(Boolean))return console.log(next?'Verified V10':'Verified V9');
 const size=next?39816:10208;
 assert(hash(old.subarray(0,size))===(next?'d5a7941a50bd43278165bd8f949b9fa57436f916a73761a41f31ef9a2f739fa3':cfg.v8)&&!old.subarray(size).some(Boolean));
 if(old.length>=bytes.length)return;
 const tx=api.approval(cfg.extend(old.length),payer,w.PublicKey.default.toBase58());
 const result=await rpc.simulateTransaction(w.VersionedTransaction.deserialize(tx.serialize({requireAllSignatures:false})),{sigVerify:false,replaceRecentBlockhash:true});
 console.log(result.context.slot,result.value.err,result.value.logs.slice(-4));
 assert.equal(result.value.err,null);
})().catch(e=>{console.error(e.message);process.exitCode=1});
