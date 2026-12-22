// Recorded-market competition. The relay never accepts client scores.
const {readFileSync}=require('node:fs');
const {randomBytes,randomInt}=require('node:crypto');
const {portfolio}=require('../devnet/verify.cjs');
const {validate}=require('../program/client.cjs');
const {inspect}=require('../program/titles.cjs');
const {PublicKey}=require('@solana/web3.js');
const html=readFileSync(require.resolve('../index.html'),'utf8');
const archive=JSON.parse(html.split('const tapes=')[1].split(',el=id=>')[0]);
const closing=JSON.parse(html.split('tapes.push(')[1].split(');')[0]);
const markets=archive.map(([,p])=>p.map(row=>row.map(v=>BigInt(Math.round(v*1e8)))));
markets.push(closing[1].map(row=>row.map(BigInt)));
if(markets.length!==121||markets.some(p=>p.length!==7||p.some(r=>r.length!==5||r.some(v=>v<=0n))))throw Error('Invalid archive');

function total(rules,ids){
 validate(rules);
 return ids.reduce((sum,id)=>sum+BigInt(portfolio(rules,markets[id]).final),0n);
}
function standings(entries){
 const all=markets.map((_,i)=>i);
 const scores=new Map();
 const rows=entries.map(entry=>{
  const key=entry.rules.join(',');
  if(!scores.has(key))scores.set(key,total(entry.rules,all));
  return {...entry,sum:String(scores.get(key))};
 });
 rows.sort((a,b)=>a.sum===b.sum?(a.strategy<b.strategy?-1:1):BigInt(a.sum)>BigInt(b.sum)?-1:1);
 let rank=0;
 return rows.map((row,i)=>{
  if(!i||row.sum!==rows[i-1].sum)rank=i+1;
  return {...row,rank};
 });
}
async function league(rpc,pid,programData){
 const {context,value:[p,d]}=await rpc.getMultipleAccountsInfoAndContext([pid,programData],'finalized');
 require('../program/live.cjs').verifyProgram(p,d);
 // Read strategies and titles from the same finalized bank. Never rank a truncated gallery.
 const bank=await rpc.getProgramAccounts(pid,{commitment:'finalized',withContext:true,minContextSlot:context.slot});
 const accounts=new Map(bank.value.map(row=>[String(row.pubkey),row.account]));
 const entries=[];
 for(const {pubkey,account} of bank.value){
  if(account.data.length!==72||account.data[0]!==2)continue;
  const title=new PublicKey(account.data.subarray(40));
  const {creator,crest,rules}=inspect(pid,pubkey,title,account,accounts.get(String(title)));
  entries.push({strategy:String(pubkey),title:String(title),creator:String(creator),crest,rules});
 }
 if(entries.length>1000)throw Error('board capacity exceeded');
 return {slot:bank.context.slot,asOf:Date.now(),windows:markets.length,rows:standings(entries)};
}

function rooms(now=Date.now){
 const active=new Map();
 const prune=()=>{for(const [id,room] of active)if(room.expires<=now())active.delete(id)};
 const timer=setInterval(prune,30000);timer.unref();
 let credits=60,updated=now();
 function handle(body){
  prune();
  const {action,id,rules}=body;
  if(action==='host'){
   validate(rules);
   credits=Math.min(60,credits+Math.max(0,now()-updated)/1000);updated=now();
   if(credits<1||active.size>=500)return {error:'busy'};
   credits--;
   const id=randomBytes(24).toString('hex');
   const pool=markets.map((_,i)=>i),ids=[];
   while(ids.length<7)ids.push(pool.splice(randomInt(pool.length),1)[0]);
   // Retain a combined balance, never the rule list or per-window moves.
   const expires=now()+600000;
   active.set(id,{expires,ids,balance:total(rules,ids)});
   return {id,expires};
  }
  const room=active.get(id);
  if(!room)return {error:'expired'};
  if(action==='join'&&(typeof body.ticket!=='string'||!/^([a-f0-9]{32})$/.test(body.ticket)))return {error:'invalid'};
  if(action==='join'&&room.result&&room.ticket!==body.ticket)return {error:'taken'};
  if(action==='join'&&!room.result){
   const guest=total(rules,room.ids);
   room.result=guest===room.balance?'draw':guest>room.balance?'guest':'host';
   room.ticket=body.ticket;delete room.balance;
  }
  if(!['join','check'].includes(action))return {error:'invalid'};
  return room.result?{expires:room.expires,result:room.result,windows:room.ids}:{expires:room.expires,result:'waiting'};
 }
 return {handle,close:()=>clearInterval(timer)};
}
module.exports={league,standings,rooms,total};
