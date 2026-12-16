'use strict';
const ui=id=>document.getElementById(id);
const {Connection,PublicKey}=solanaWeb3;
const {loader,plan}=agonLoader(solanaWeb3);
const rpc=new Connection('https://api.devnet.solana.com','confirmed');
const payer=new PublicKey(AGON.wallet);
const equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const requireOK=(b,msg)=>{if(!b)throw Error(msg)};
const statusText=msg=>ui('status').textContent=msg;
const fmt=n=>(n/1e9).toFixed(9)+' devnet SOL';
ui('wallet').textContent=AGON.wallet;
ui('address').textContent=AGON.program;
ui('digest').textContent=AGON.sha;
let provider,programBytes,config;
async function check(){
 requireOK(provider.publicKey?.equals(payer),'Switch to the required wallet and reconnect.');
 requireOK(await rpc.getGenesisHash()==='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG','Unexpected cluster. Stopped.');
}
async function inspect(){
 const [p,d,b]=await rpc.getMultipleAccountsInfo([config.program,config.data,config.buffer]);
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
 const missing=config.writes.filter(w=>!b||!equal(b.data.slice(37+w.offset,37+w.offset+w.part.length),w.part));
 ui('progress').value=b?13-missing.length:0;
 return {missing,buffer:b};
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
 requireOK(provider?.connect&&provider?.signTransaction,'Extension unavailable. Open in a browser with the selected wallet installed.');
 await provider.connect();
 await check();
 const response=await fetch('agon.so',{cache:'no-store'});
 requireOK(response.ok,'Missing program binary.');
 programBytes=new Uint8Array(await response.arrayBuffer());
 const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',programBytes)),b=>b.toString(16).padStart(2,'0')).join('');
 requireOK(sha===AGON.sha,'Binary digest mismatch. Stopped.');
 const [buffer,data,program]=await Promise.all([37+programBytes.length,45+programBytes.length,36].map(n=>rpc.getMinimumBalanceForRentExemption(n)));
 requireOK(buffer>0&&data>0&&program>0&&buffer+data+program<200000000,'Unexpected rent quote.');
 config=await plan(payer,programBytes,sha,{buffer,program});
 requireOK(config.program.toBase58()===AGON.program,'Program address mismatch.');
 const state=await inspect();if(state.done)return;
 const balance=await rpc.getBalance(payer);
 const count=state.missing.length+(state.buffer?1:2);
 const estimate=data+program+count*5000-(state.buffer?.lamports||0);
 ui('estimate').textContent=fmt(estimate)+' remaining · '+count+' transactions · Balance '+fmt(balance);
 requireOK(balance>=estimate,'Insufficient devnet SOL.');
 ui('go').hidden=false;
 statusText('Wallet and binary matched. Review the transactions in your extension.');
}
async function submit(txs,label){
 await check();
 const fresh=await rpc.getLatestBlockhash();
 for(const tx of txs){tx.recentBlockhash=fresh.blockhash;tx.feePayer=payer}
 const messages=txs.map(t=>Uint8Array.from(t.serializeMessage()));
 statusText(label+' · Review in your wallet.');
 const signed=txs.length>1&&provider.signAllTransactions?
  await provider.signAllTransactions(txs):[await provider.signTransaction(txs[0])];
 requireOK(signed.length===txs.length,'Incomplete signatures.');
 for(let i=0;i<signed.length;i++){
  const tx=signed[i];
  requireOK(equal(messages[i],tx.serializeMessage())&&tx.verifySignatures(),'Unexpected wallet message or invalid signature.');
  statusText(label+' · Confirming '+(i+1)+' of '+signed.length);
  const signature=await rpc.sendRawTransaction(tx.serialize(),{preflightCommitment:'confirmed',maxRetries:3});
  link('tx',signature);
  const res=await rpc.confirmTransaction({...fresh,signature},'confirmed');
  requireOK(!res.value.err,'Transaction failed. Inspect the explorer receipt.');
  ui('progress').value++;
 }
}
async function deploy(){
 let s=await inspect();if(s.done)return;
 if(!s.buffer)await submit([config.init],'Create upload buffer');
 s=await inspect();
 requireOK(s.buffer,'Buffer not visible yet. Reconnect to retry.');
 const size=provider.signAllTransactions?4:1;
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
  try{await action()}catch(e){statusText(e.message+' Reconnect to check progress.')}
  finally{document.querySelectorAll('button').forEach(b=>b.disabled=false)}
 };
}
bind('phantom',()=>prepare(window.phantom?.solana));
bind('solflare',()=>prepare(window.solflare));
bind('go',deploy);
