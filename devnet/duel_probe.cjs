// Unsigned, ephemeral state only. No wallet, signing or send RPC.
const {PublicKey,Keypair,Transaction,SystemProgram}=require('@solana/web3.js');
const {publish,challenge,validate,checkpoint}=require('../program/client.cjs');
const assert=require('node:assert/strict');
const program=new PublicKey('Eo1kHxpmJdswf9aMqUFqQWMB5oWTeGBt1fDfX2nZmRPV');
const payer=new PublicKey('H5EK5Kns1kQkjnCHj5R24xYYYdkPb2EVmM9vHbRFrMY1');
const rpc=async(method,params=[])=>{
 const response=await fetch('https://api.devnet.solana.com',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({jsonrpc:'2.0',method,id:1,params}),signal:AbortSignal.timeout(15000)});
 const payload=await response.json();
 if(!response.ok||payload.error)throw Error(payload.error?.message||'RPC unavailable');
 return payload.result;
};
async function probe(defense,rules,{request=rpc,self=false,tick=false}={}){
 validate(defense);validate(rules);
 const [genesis,sRent,mRent]=await Promise.all([request('getGenesisHash'),...[64,584].map(n=>request('getMinimumBalanceForRentExemption',[n]))]);
 assert.equal(genesis,'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG');
 const [strategy,match,player]=Array.from({length:3},()=>Keypair.generate().publicKey);
 const tx=new Transaction({feePayer:payer,recentBlockhash:PublicKey.default.toBase58()});
 tx.add(...publish(program,payer,strategy,defense,sRent),
   ...(self?[]:[SystemProgram.transfer({fromPubkey:payer,toPubkey:player,lamports:mRent})]),
   ...challenge(program,self?payer:player,strategy,match,rules,mRent));
 if(tick)tx.add(checkpoint(program,match,0));
 const payload=tx.serialize({requireAllSignatures:false}).toString('base64');
 const {context,value}=await request('simulateTransaction',[payload,{sigVerify:false,replaceRecentBlockhash:true,
   commitment:'confirmed',encoding:'base64',accounts:{encoding:'base64',addresses:[strategy,match].map(String)}}]);
 if(self){
   assert.deepEqual(value.err,{InstructionError:[3,{Custom:12}]});
   return {simulationOnly:true,slot:context.slot,selfChallengeRejected:true};
 }
 if(value.err)throw Error('Simulation failed '+JSON.stringify(value.err));
 const [s,m]=value.accounts.map((a,i)=>{
   assert(a&&!a.executable&&a.owner===String(program)&&a.data[1]==='base64');
   const b=Buffer.from(a.data[0],'base64');
   assert.equal(b.length,i?584:64);
   return b;
 });
 assert.deepEqual([...s.subarray(0,4)],[1,...defense]);
 assert.deepEqual(s.subarray(8,40),payer.toBuffer());
 assert.deepEqual([...m.subarray(0,3)],[1,0,0]);
 assert.deepEqual(m.subarray(8,40),strategy.toBuffer());
 assert.deepEqual(m.subarray(40,72),player.toBuffer());
 assert.deepEqual([...m.subarray(144,147)],defense);
 assert.deepEqual([...m.subarray(216,219)],rules);
 assert(m.readBigUInt64LE(72)>0n);
 return {simulationOnly:true,program:String(program),slot:context.slot,units:value.unitsConsumed,defense,rules};
}
module.exports={probe};
if(require.main===module)probe([7,12,1],[21,8,1]).then(console.log).catch(e=>{console.error(e);process.exitCode=1});
