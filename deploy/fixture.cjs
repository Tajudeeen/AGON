const web3=require('@solana/web3.js');
const {plan}=require('./loader.js')(web3);
const fs=require('node:fs');
const bytes=fs.readFileSync(__dirname+'/../program/agon.so');
const digest=require('node:crypto').createHash('sha256').update(bytes).digest('hex');
const [key,hash,b,p]=process.argv.slice(2);
const payer=new web3.PublicKey(key);
plan(payer,bytes,digest,{buffer:Number(b),program:Number(p)}).then(({program,data,buffer,init,writes,finish})=>{
 const messages=[init,...writes.map(w=>w.tx),finish].map(tx=>{
   tx.feePayer=payer;tx.recentBlockhash=hash;
   const packet=tx.serialize({requireAllSignatures:false});
   if(packet.length>1232)throw Error('oversize');
   return packet.toString('base64');
 });
 console.log(JSON.stringify({program,data,buffer,messages}));
});
