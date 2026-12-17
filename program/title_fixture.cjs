// Bridge the unsigned JS client to LiteSVM. No wallet secrets cross this pipe.
const {PublicKey}=require('@solana/web3.js');
const titles=require('./titles.cjs');
const scheduled=require('./scheduled_titles.cjs');
function scheduledDuel(programId,player,strategy,title,match,rules,rent,sponsor,authority,cranker){
  const o={programId,player,strategy,title,match,rules,rent,sponsor,authority,cranker,
    currentSlot:10000n,intervalSlots:100n,iterations:96n,feeLimit:5000n,budget:480000n};
  const plan=scheduled.template(o);
  return [...scheduled.open(o),plan.create,...plan.execution];
}
const {checkpoint}=require('./client.cjs');
function drawnDuel(programId,player,strategy,title,match,rules,rent,sponsor,authority,cranker,entropy){
  const client=require('./draw_client.cjs');
  const o={programId,player,strategy,title,match,rules,rent,sponsor,authority,cranker,
    currentSlot:10000n,intervalSlots:100n,iterations:96n,feeLimit:5000n,budget:480000n};
  if(entropy?.nonce)return require('./v9.cjs').open(o,Buffer.from(entropy.nonce));
  if(!entropy)return client.open(o);
  const plan=client.plan(o,Buffer.from(entropy));
  return [plan.create,...plan.execution];
}
const input=require('node:readline').createInterface({input:process.stdin});
input.on('line',line=>{
  const {op,args}=JSON.parse(line);
  const parsed=args.map(a=>typeof a==='string'?new PublicKey(a):
    a?.rev!==undefined?BigInt(a.rev):a?.data?{...a,owner:new PublicKey(a.owner),data:Buffer.from(a.data,'hex')}:a);
  const value=op==='delegate'?require('./v9.cjs').delegateDerived(parsed[0],parsed[1],Buffer.from(parsed[2]),parsed[3]):(op==='draw'?drawnDuel:op==='scheduled'?scheduledDuel:op==='checkpoint'?checkpoint:titles[op])(...parsed);
  const body=op==='inspect'?value:[value].flat().map(ix=>({
    program:ix.programId,keys:ix.keys,data:ix.data.toString('hex')
  }));
  console.log(JSON.stringify(body,(_,v)=>typeof v==='bigint'?String(v):v));
});
