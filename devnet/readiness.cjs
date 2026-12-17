// No keys, wallet or transaction. Check the same ledger snapshot for every feed.
const {rpc}=require('./rpc.cjs');
const {PublicKey,SYSVAR_CLOCK_PUBKEY}=require('@solana/web3.js');
const {decode}=require('./feeds.cjs');
const {catalog}=require('../program/draw.cjs');
const {ER_HYDRA}=require('../program/keeper.cjs');
const {programId}=require('../program/v9.cjs');
async function readiness(request=rpc){
 const keys=catalog.map(f=>new PublicKey(f.address));
 const {context,value}=await request('getMultipleAccounts',
   [[SYSVAR_CLOCK_PUBKEY,programId,ER_HYDRA,...keys].map(String),{encoding:'base64'}],20000);
 const [clock,program,hydra,...accounts]=value;
 if(!clock||accounts.length!==keys.length)throw Error('incomplete snapshot');
 const now=Number(Buffer.from(clock.data[0],'base64').readBigInt64LE(32));
 const feeds=keys.map((key,i)=>{
   try{
     const {ts}=decode(accounts[i],i,now,keys);
     return {asset:catalog[i].symbol,ageSeconds:now-ts};
   }catch(e){return {asset:catalog[i].symbol,error:e.message}}
 });
 return {region:process.env.AGON_REGION==='as'?'Asia':'Europe',slot:context.slot,now,
   executable:!!program?.executable,hydra:!!hydra?.executable,feeds};
}
if(require.main===module)readiness().then(report=>{
 console.log(JSON.stringify(report));
 if(!report.executable||!report.hydra||report.feeds.some(f=>f.error))process.exitCode=1;
}).catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={readiness};
