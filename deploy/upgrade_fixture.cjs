const web3=require('@solana/web3.js');
const api=require('./loader.js')(web3);
const [wallet,hash,rent]=process.argv.slice(2);
const payer=new web3.PublicKey(wallet);
const next=process.argv.includes('--v10');
const bytes=require('fs').readFileSync(__dirname+(next?'/releases/agon-v10.so':'/../program/agon_v9.so'));
const digest=require('crypto').createHash('sha256').update(bytes).digest('hex');
(async()=>{
 const u=await require('./upgrade.js')(web3,api,payer,bytes,digest,Number(rent));
 const txs=[u.init,...u.writes.map(w=>w.tx)];
 for(let n=next?39816:10208;n<bytes.length;n+=10240)txs.push(u.extend(n));
 txs.push(u.finish);
 console.log(JSON.stringify({buffer:u.buffer,messages:txs.map(t=>{
   const raw=api.approval(t,payer,hash).serialize({requireAllSignatures:false});
   if(raw.length>1232)throw Error('packet too large');
   return raw.toString('base64');
 })}));
})();
