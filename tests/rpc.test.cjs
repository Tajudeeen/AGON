const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const src=fs.readFileSync(__dirname+'/../index.html','utf8').split('// BEGIN AGON RPC')[1].split('// END AGON RPC')[0];
const create=new Function(src+'; return devnetTransport')();
const genesis='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
function fixture(reply){
  const calls=[],waits=[];
  let now=100;
  const transport=create(()=>{},async(url,opts)=>{
    const {id,method}=JSON.parse(opts.body);
    const backup=url.includes('tatum');
    calls.push({id,method,backup,now});
    const data=reply(method,backup,calls);
    if(data instanceof Response)return data;
    return Response.json({jsonrpc:'2.0',id,...(data||{result:method==='getGenesisHash'?genesis:1})});
  },async n=>{now+=n;waits.push(n)},()=>now);
  let id=0;
  return {calls,waits,transport,fetch:async method=>(await transport('',{body:JSON.stringify({id:++id,method,params:[]})})).json()};
}
test('HTTP 429 switches to a genesis-checked backup and honors Retry-After',async()=>{
 const f=fixture((m,b)=>m==='getGenesisHash'?null:!b?new Response('',{status:429,headers:{'Retry-After':'120'}}):null);
 assert.equal((await f.fetch('getMultipleAccounts')).result,1);
 assert.deepEqual(f.calls.map(c=>c.backup),[false,false,true,true]);
 await f.fetch('getLatestBlockhash');
 assert(f.calls.at(-1).backup);
});
test('JSON 429 and timeouts back off, then recover',async()=>{
 let n=0;
 const f=fixture(m=>{
   if(m==='getGenesisHash')return;
   if(++n===1)return {error:{code:429,message:'busy'}};
   if(n===2)throw Error('timeout');
 });
 assert.equal((await f.fetch('getSignatureStatuses')).result,1);
 assert(f.waits[0]>=1500);
});
test('wrong cluster cannot receive account reads or signed packets',async()=>{
 const f=fixture(()=>({result:'mainnet'}));
 await assert.rejects(f.fetch('sendTransaction'),/identity check/);
 assert(f.calls.every(c=>c.method==='getGenesisHash'));
});
test('an ambiguous submission never sends another packet',async()=>{
 const f=fixture(m=>{if(m==='sendTransaction')throw Error('connection reset')});
 await assert.rejects(f.fetch('sendTransaction'),/uncertain/);
 assert.equal(f.calls.filter(c=>c.method==='sendTransaction').length,1);
});
test('cache coalesces rent and directory reads, preserves ids and never caches blockhashes',async()=>{
 const f=fixture(()=>null);
 for(const m of ['getProgramAccounts','getMinimumBalanceForRentExemption','getLatestBlockhash','getSignatureStatuses']){
   const [a,b]=await Promise.all([f.fetch(m),f.fetch(m)]);
   assert.notEqual(a.id,b.id);
   assert.equal(f.calls.filter(c=>c.method===m).length,m==='getProgramAccounts'||m.includes('Rent')?1:2);
 }
 f.transport.clear();
 await f.fetch('getProgramAccounts');
 assert.equal(f.calls.filter(c=>c.method==='getProgramAccounts').length,2);
});
test('outage gives a bounded wait and preflight errors stay visible',async()=>{
 const f=fixture(()=>new Response('',{status:429,headers:{'Retry-After':'60'}}));
 await assert.rejects(f.fetch('getProgramAccounts'),/Retry in 60s/);
 assert.equal(f.calls.length,2);
 const g=fixture(m=>m==='sendTransaction'?{error:{code:-32002,message:'simulation failed'}}:null);
 assert.equal((await g.fetch('sendTransaction')).error.code,-32002);
 assert.equal(g.calls.length,2);
});
test('one shared read covers public verification and rent, never wallet inputs or signed bytes',async()=>{
 const pid='program',address='3Z2Zw8Vyyx5wTrAxFs5vF7XbTvRbAQJ1ttQbTJXbeaws';
 const browser=new Function('location','pid',src+'; return devnetTransport')({protocol:'https:'},pid);
 const urls=[],direct=[];
 const t=browser(()=>{},async(url,opt)=>{
  if(url.includes('onrender.com')){
   urls.push(url);assert.equal(opt.body,undefined);
   return Response.json({slot:10,asOf:Date.now(),genesis,accounts:[1,2].map(()=>({data:['AA==','base64']})),rents:[515000,535600]});
  }
  const {method,id}=JSON.parse(opt.body);direct.push(method);
  return Response.json({jsonrpc:'2.0',id,result:method==='getGenesisHash'?genesis:1});
 });
 const call=async(method,params=[])=>(await (await t('',{body:JSON.stringify({method,params,id:1})})).json()).result;
 assert.equal(await call('getGenesisHash'),genesis);
 assert.equal((await call('getMultipleAccounts',[[pid,address],{commitment:'finalized'}])).context.slot,10);
 assert.equal(await call('getMinimumBalanceForRentExemption',[72]),515000);
 assert.equal(await call('getMinimumBalanceForRentExemption',[80]),535600);
 await call('getMultipleAccounts',[['player',address],{commitment:'finalized'}]);
 await call('getLatestBlockhash');await call('sendTransaction',['signed']);
 assert.deepEqual(direct,['getGenesisHash','getMultipleAccounts','getLatestBlockhash','sendTransaction']);
 assert.equal(urls.length,1);
});
