'use strict';
const ui=id=>document.getElementById(id);
const {Connection,PublicKey}=solanaWeb3;
const {loader,plan,seedFor,approval,verifiedPacket}=agonLoader(solanaWeb3);
const devnet='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
const routes=['https://solana-devnet.gateway.tatum.io',...(AGON.relay?[location.origin+'/rpc']:[]),'https://api.devnet.solana.com'].map(url=>({url,ready:0,verified:false}));
const pause=ms=>new Promise(ok=>setTimeout(ok,ms));
let current=0, nextCall=0;
const recent=[];
async function reserve(count){
 if(current===routes.length-1)return;
 while(true){
  while(recent.length&&Date.now()-recent[0]>=63000)recent.shift();
  if(recent.length+count<=5)return;
  const seconds=Math.ceil((recent[recent.length+count-6]+63000-Date.now())/1000);
  ui('network').textContent='Next devnet request in '+seconds+'s · Keep this tab open';
  await pause(1000);
 }
}
async function request(route,body){
 await reserve(1);
 if(current!==routes.length-1)recent.push(Date.now());
 await pause(Math.max(0,nextCall-Date.now()));
 nextCall=Date.now()+1600;
 ui('network').textContent=['Tatum',...(AGON.relay?['AGON relay']:[]),'Solana'][current]+' · '+JSON.parse(body).method;
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),21000);
 try{
  const r=await fetch(route.url,{method:'POST',headers:{'Content-Type':'application/json'},body,signal:abort.signal,credentials:'omit'});
  const json=await r.clone().json().catch(()=>null);
  if(r.status===429||Number(json?.error?.code)===429){
    const retry=r.headers.get('Retry-After');
    const ms=retry?(Number.isFinite(+retry)?Number(retry)*1000:Date.parse(retry)-Date.now()):0;
    route.ready=Date.now()+Math.max(current===routes.length-1?15000:63000,ms||0);
    throw Error('Devnet rate limit');
  }
  if(json?.error?.message?.includes('paid plans'))throw Error('Provider does not support this request');
  if([-32005,-32004].includes(json?.error?.code))throw Error('Devnet provider unavailable');
  if(!r.ok||!json||json.id!==JSON.parse(body).id)throw Error('Invalid devnet response (HTTP '+r.status+')');
  return {r,json};
 }finally{clearTimeout(timer)}
}
async function resilientFetch(_,options){
 const body=options.body,method=JSON.parse(body).method;
 let failure='Connection unavailable';const before=ui('status').textContent;
 for(let attempt=0;attempt<6;attempt++){
  if(routes[current].ready>Date.now())current=routes.reduce((a,r,i)=>r.ready<routes[a].ready?i:a,current);
  const route=routes[current],delay=route.ready-Date.now();
  if(delay>90000)break;
  if(delay>0){
    statusText('Retrying '+method+' in '+Math.ceil(delay/1000)+' seconds…');
    await pause(delay+50);
  }
  try{
    if(!route.verified&&method!=='getGenesisHash'){
      const check=await request(route,JSON.stringify({id:1,method:'getGenesisHash',jsonrpc:'2.0',params:[]}));
      if(check.json.result!==devnet)throw Error('Cluster mismatch');
      route.verified=true;
    }
    const {json,r}=await request(route,body);
    if(method==='getGenesisHash'){
      if(json.result!==devnet)throw Error('Cluster mismatch');
      route.verified=true;
    }
    ui('network').textContent=['Tatum',...(AGON.relay?['AGON relay']:[]),'Solana'][current]+' · Devnet verified';statusText(before);
    return r;
  }catch(e){
    route.ready=Math.max(route.ready,Date.now()+2500*(attempt+1));
    route.verified=false;
    failure=e.name==='AbortError'?'Request timed out':e.message;current=(current+1)%routes.length;
    statusText('Switching devnet connection. Keep this page open…');
  }
 }
 throw Error(method+' failed. '+failure+'.');
}
const rpc=new Connection(routes[0].url,{commitment:'confirmed',fetch:resilientFetch,disableRetryOnRateLimit:true});

ui('wallet').textContent=AGON.wallet;
let payer;
const equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const requireOK=(b,msg)=>{if(!b)throw Error(msg)};
const statusText=msg=>ui('status').textContent=msg;
const fmt=n=>(n/1e9).toFixed(9)+' devnet SOL';

ui('address').textContent=AGON.program;
ui('digest').textContent=AGON.sha;
let provider,programBytes,config;
async function check(){
 requireOK(provider.publicKey?.equals(payer),'Switch to the required wallet and reconnect.');
 if(!routes[current].verified)requireOK(await rpc.getGenesisHash()==='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG','Unexpected cluster. Stopped.');
}
async function inspect(){
 if(AGON.upgrade)return inspectUpgrade();
 const [p,d,b,wallet]=await rpc.getMultipleAccountsInfo([config.program,config.data,config.buffer,payer]);
 if(p||d){
  requireOK(p?.executable&&p.owner.equals(loader)&&p.data.readUInt32LE(0)===2&&
    equal(p.data.slice(4),config.data.toBytes())&&d?.owner.equals(loader)&&d.data.readUInt32LE(0)===3&&
    d.data[12]===1&&equal(d.data.slice(13,45),payer.toBytes())&&equal(d.data.slice(45),programBytes),
    'Unexpected deployment state or authority. Stopped.');
  ui('go').hidden=true;
  ui('progress').value=14;
  statusText('Deployed. Program bytes and upgrade authority verified on devnet.');
  link('address',AGON.program);
  return {done:true};
 }
 if(b)requireOK(b.owner.equals(loader)&&b.data.length===37+programBytes.length&&
  b.data.readUInt32LE(0)===1&&b.data[4]===1&&equal(b.data.slice(5,37),payer.toBytes()),
  'Buffer owner, authority or length mismatch.');
 const repair=b?await config.repair(b.data.slice(37)):null;
 const missing=config.writes.filter(w=>!b||!equal(b.data.slice(37+w.offset,37+w.offset+w.part.length),w.part));
 ui('progress').value=repair?13:b?13-missing.length:0;
 return {repair,missing,buffer:b,balance:wallet?.lamports||0};
}
function link(kind,key){
 const a=document.createElement('a'),li=document.createElement('li');
 a.href='https://explorer.solana.com/'+kind+'/'+key+'?cluster=devnet';
 a.target='_blank';a.rel='noopener noreferrer';
 a.textContent=(kind==='tx'?'Transaction ':'Program ')+key.slice(0,12)+'…';
 li.append(a);ui('receipts').append(li);
}
async function prepare(wallet){
 provider=wallet;
 requireOK(provider?.connect&&provider?.signTransaction,'Open this link inside Phantom.');
 await provider.connect();
 payer=new PublicKey(provider.publicKey.toString());
 requireOK((await PublicKey.createWithSeed(payer,seedFor(AGON.upgrade?AGON.previous:AGON.sha),loader)).toBase58()===AGON.program,'Switch to the required wallet and reconnect.');
 ui('wallet').textContent=payer.toBase58();
 await check();
 const response=await fetch('agon.so',{cache:'no-store'});
 requireOK(response.ok,'Missing program binary.');
 programBytes=new Uint8Array(await response.arrayBuffer());
 const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',programBytes)),b=>b.toString(16).padStart(2,'0')).join('');
 requireOK(sha===AGON.sha,'Binary digest mismatch. Stopped.');
 if(AGON.upgrade)return prepareUpgrade(sha);
 const fees=[];
 for(const size of [37+programBytes.length,45+programBytes.length,36])fees.push(await rpc.getMinimumBalanceForRentExemption(size));
 const [buffer,data,program]=fees;
 requireOK(buffer>0&&data>0&&program>0&&buffer+data+program<200000000,'Unexpected rent quote.');
 config=await plan(payer,programBytes,sha,{buffer,program});
 requireOK(config.program.toBase58()===AGON.program,'Program address mismatch.');
 const state=await inspect();if(state.done)return;
 const balance=state.balance;
 const count=state.repair?1:state.missing.length+(state.buffer?1:2);
 const estimate=data+program+count*5000-(state.buffer?.lamports||0);
 ui('estimate').textContent=fmt(estimate)+' remaining · '+count+(count===1?' transaction':' transactions')+' · Balance '+fmt(balance);
 requireOK(balance>=estimate,'Insufficient devnet SOL.');
 ui('mode').hidden=!provider.signAllTransactions;
 ui('go').hidden=false;
 if(state.repair){
   if(ui('mode'))ui('mode').hidden=true;
   statusText('Verified V7 upload. One transaction updates the sBPF headers and deploys at the same address. Your wallet retains upgrade authority.');
   return;
 }
 statusText('Wallet and program matched. Review the requests in Phantom. Keep this page open.');
}
async function submit(txs,label,repair=false){
 await check();
 await reserve(1+txs.length*2);
 const fresh=await rpc.getLatestBlockhash();
 const requests=txs.map(tx=>approval(tx,payer,fresh.blockhash));
 const messages=requests.map(t=>Uint8Array.from(t.serializeMessage()));
 statusText(label+' · Review in your wallet.');
 const signed=requests.length>1?
  await provider.signAllTransactions(requests):[await provider.signTransaction(requests[0])];
 requireOK(signed.length===txs.length,'Incomplete signatures.');
 const packets=messages.map((message,i)=>verifiedPacket(message,signed[i]));
 for(let i=0;i<packets.length;i++){
  statusText(label+' · Confirming '+(i+1)+' of '+signed.length);
  if(repair)requireOK((await inspect()).repair,'Upload changed while signing. Stopped.');
  if(txs[i]===config.finish){
    const state=await inspect();
    requireOK(state.buffer&&!state.missing.length&&!state.remaining,'Program upload did not verify.');
  }
  requireOK(provider.publicKey?.equals(payer),'Wallet changed.');
  const signature=await rpc.sendRawTransaction(packets[i],{preflightCommitment:'confirmed',maxRetries:3});
  link('tx',signature);
  let confirmed=false;
  for(let attempt=0;attempt<30;attempt++){
    await new Promise(resolve=>setTimeout(resolve,950));
    const result=(await rpc.getSignatureStatuses([signature])).value[0];
    requireOK(!result?.err,'Transaction failed. Inspect the receipt.');
    if(['confirmed','finalized'].includes(result?.confirmationStatus)){confirmed=true;break}
  }
  requireOK(confirmed,'Confirmation timed out.');
  ui('progress').value++;
 }
}
async function deploy(){
 if(AGON.upgrade)return deployUpgrade();
 if(current!==routes.length-1){
   current=routes.length-1;
   try{await check()}catch(e){current=0;await check()}
 }
 let s=await inspect();if(s.done)return;
 if(s.repair){
   await submit([s.repair],'Repair sBPF headers and deploy',true);
   requireOK((await inspect()).done,'Deployment confirmation pending.');
   return;
 }
 if(!s.buffer)await submit([config.init],'Create upload buffer');
 s=await inspect();
 requireOK(s.buffer,'Buffer not visible yet. Reconnect to retry.');
 const size=provider.signAllTransactions&&!ui('small').checked?2:1;
 for(let i=0;i<s.missing.length;i+=size)
  await submit(s.missing.slice(i,i+size).map(w=>w.tx),'Write program bytes');
 s=await inspect();
 requireOK(s.buffer&&!s.missing.length,'Upload incomplete. Reconnect to resume.');
 await submit([config.finish],'Deploy and retain upgrade authority');
 requireOK((await inspect()).done,'Waiting for network confirmation. Reconnect to check.');
}
function bind(id,action){
 ui(id).onclick=async()=>{
  document.querySelectorAll('button').forEach(b=>b.disabled=true);
  ui('go').hidden=true;
  statusText('Checking devnet…');
  try{await action()}catch(e){
    const details=[e.message,...(e.logs||[])].join(' ');
    if(/sbpf_version|unsupported sbpf/i.test(details)){
      statusText('Devnet rejected the executable version. Stop here and keep the upload buffer. Retrying the same file cannot fix this.');
      return;
    }
    const message=e.message||'Request cancelled.';ui('small').checked=true;statusText(message.includes('connections are busy')?message:message+' Reconnect to check confirmed progress.')}
  finally{document.querySelectorAll('button').forEach(b=>b.disabled=false)}
 };
}
function injected(){return window.phantom?.solana || (window.solana?.isPhantom?window.solana:null)}
const base=location.origin+(AGON.upgrade?'/?v=9':'/?v=8');
ui('open').href='https://phantom.com/ul/browse/'+encodeURIComponent(base)+'?ref='+encodeURIComponent(location.origin);
function detect(){
 const present=!!injected();
 ui('open').hidden=present;
 ui('phantom').hidden=!present;
 statusText(present?'Connect to review. Connecting does not sign.':'If the link stays in your browser, paste this address into Phantom’s Explore tab.');
}
detect();
if(!injected())setTimeout(detect,1000);
bind('phantom',()=>prepare(injected()));
bind('go',deploy);
