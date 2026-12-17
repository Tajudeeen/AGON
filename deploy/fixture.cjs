const web3=require('@solana/web3.js');
const {plan,approval}=require('./loader.js')(web3);
const fs=require('node:fs');
const bytes=fs.readFileSync(__dirname+'/../program/agon.so');
const sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const [key,hash,b,p,mode]=process.argv.slice(2);
const payer=new web3.PublicKey(key);
const rent={buffer:Number(b),program:Number(p)};
(async()=>{
 const cfg=await plan(payer,bytes,sha(bytes),rent);
 const {program,data,buffer}=cfg;
 let upload=cfg,finish=cfg.finish;
 if(mode==='repair'){
   const old=Buffer.from(bytes);
   for(const offset of [24,80,88,10096])old.writeBigUInt64LE(120n,offset);
   old.writeUInt32LE(0,48);
   old.writeUInt32LE(5,68);
   upload=await plan(payer,old,sha(old),rent);
   if(!upload.program.equals(program)||!upload.buffer.equals(buffer))throw Error('seed drift');
   finish=await cfg.repair(old);
   if(!finish)throw Error('V7 fixture mismatch');
   old[1234]^=1;
   if(await cfg.repair(old))throw Error('unexpected migration');
 }
 const messages=[upload.init,...upload.writes.map(w=>w.tx),finish].map(tx=>{
   const packet=approval(tx,payer,hash).serialize({requireAllSignatures:false});
   if(packet.length>1232)throw Error('oversize');
   return packet.toString('base64');
 });
 console.log(JSON.stringify({program,data,buffer,messages}));
})();
