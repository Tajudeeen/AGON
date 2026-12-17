// Retain the chain clock alongside each batch. Never invent a missed checkpoint.
const {rpc}=require('./rpc.cjs');
const {catalog}=require('../program/draw.cjs');
const {SYSVAR_CLOCK_PUBKEY}=require('@solana/web3.js');
async function capture(){
 const snapshots=[];
 for(let i=0;i<7;i++){
  if(i){
   while(nextTime(i)>3100){
    await new Promise(r=>setTimeout(r,2300));
    await rpc('getSlot',[],8000);
   }
   await new Promise(r=>setTimeout(r,Math.max(0,nextTime(i))));
  }
  const {context,value}=await rpc('getMultipleAccounts',[[String(SYSVAR_CLOCK_PUBKEY),...catalog.map(x=>x.address)],{encoding:'base64'}],15000);
  const clock=value.shift();
  const now=Number(Buffer.from(clock.data[0],'base64').readBigInt64LE(32));
  const accounts=value.map(({data,owner,executable})=>({data,owner,executable}));
  console.log(context.slot,now);
  snapshots.push({slot:context.slot,now,clock,accounts});
 }
 function nextTime(i){return (snapshots[0].now+15*i)*1000+300-Date.now()}
 return {region:process.env.AGON_REGION==='as'?'as':'eu',start:snapshots[0].now,snapshots};
}
if(require.main===module)capture().then(t=>require('fs').writeFileSync(process.argv[2],JSON.stringify(t)+'\n',{flag:'wx'}));
