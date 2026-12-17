// Read-only devnet check. No keypair, wallet, signature or broadcast.
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const w=require('@solana/web3.js');
const {loader,plan,approval}=require('./loader.js')(w);
const assert=require('node:assert/strict');
const payer=new w.PublicKey(process.argv[2]);
const binary=fs.readFileSync(__dirname+'/../program/agon.so');
const digest=createHash('sha256').update(binary).digest('hex');
async function rpc(method,params=[]){
  const response=await fetch('https://api.devnet.solana.com',{method:'POST',
    headers:{'content-type':'application/json'},signal:AbortSignal.timeout(20000),
    body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
  if(!response.ok)throw Error('Devnet HTTP '+response.status);
  const {result,error}=await response.json();
  if(error)throw Error(error.message);
  return result;
}
async function check(){
  assert.equal(await rpc('getGenesisHash'),'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG');
  const program=await rpc('getMinimumBalanceForRentExemption',[36]);
  const cfg=await plan(payer,binary,digest,{buffer:1,program});
  const addresses=[cfg.program,cfg.data,cfg.buffer].map(String);
  const {value:[p,d,b],context}=await rpc('getMultipleAccounts',[addresses,{commitment:'confirmed',encoding:'base64'}]);
  assert(!p&&!d&&b&&!b.executable&&b.owner===String(loader),'expected pending upload');
  const raw=Buffer.from(b.data[0],'base64');
  assert.equal(raw.readUInt32LE(),1);
  assert.equal(raw[4],1);
  assert.deepEqual(raw.subarray(5,37),payer.toBuffer());
  const repair=await cfg.repair(raw.subarray(37));
  assert(repair,'expected exact V7 image');
  const packet=approval(repair,payer,w.PublicKey.default.toBase58()).serialize({requireAllSignatures:false});
  const reply=await rpc('simulateTransaction',[packet.toString('base64'),{
    minContextSlot:context.slot,commitment:'confirmed',encoding:'base64',sigVerify:false,
    replaceRecentBlockhash:true,accounts:{addresses,encoding:'base64'}}]);
  const sim=reply.value;
  if(sim.err)throw Error(JSON.stringify([sim.err,sim.logs]));
  const [deployed,data,buffer]=sim.accounts;
  assert(deployed.executable&&deployed.owner===String(loader)&&data.owner===String(loader));
  const header=Buffer.from(deployed.data[0],'base64'),body=Buffer.from(data.data[0],'base64');
  assert.equal(header.readUInt32LE(),2);
  assert.deepEqual(header.subarray(4),cfg.data.toBuffer());
  assert.equal(body.readUInt32LE(),3);
  assert.equal(body[12],1);
  assert.deepEqual(body.subarray(13,45),payer.toBuffer());
  assert.deepEqual(body.subarray(45),binary);
  assert(!buffer||buffer.lamports===0);
  console.log({simulationOnly:true,slot:reply.context.slot,program:addresses[0],digest,
    packetBytes:packet.length,estimatedLamports:deployed.lamports+data.lamports+sim.fee-b.lamports});
}
check().catch(e=>{console.error(e.message);process.exitCode=1});
