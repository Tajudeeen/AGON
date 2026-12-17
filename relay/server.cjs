// A single public read model. No client-provided RPC calls, addresses or signed bytes.
const http=require('node:http');
const {createHash}=require('node:crypto');
const {Connection,PublicKey}=require('@solana/web3.js');
const {inspect}=require('../program/titles.cjs');
const pid=new PublicKey('Eo1kHxpmJdswf9aMqUFqQWMB5oWTeGBt1fDfX2nZmRPV');
const loader=new PublicKey('BPFLoaderUpgradeab1e11111111111111111111111');
const [data]=PublicKey.findProgramAddressSync([pid.toBuffer()],loader);
const digest='d5a7941a50bd43278165bd8f949b9fa57436f916a73761a41f31ef9a2f739fa3';
async function snapshot(){
  const rpc=new Connection(process.env.AGON_DEVNET_RPC||'https://api.devnet.solana.com',{
    commitment:'finalized',disableRetryOnRateLimit:true,
    fetch:(url,options)=>fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(9000)})
  });
  if(await rpc.getGenesisHash()!=='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG')throw Error('cluster');
  const results=await rpc.getProgramAccounts(pid,{filters:[{dataSize:72},{memcmp:{offset:0,bytes:'3'}}]});
  const keys=results.slice(0,40).flatMap(x=>[x.pubkey,new PublicKey(x.account.data.subarray(40))]);
  const {value:[p,d,...accounts],context}=await rpc.getMultipleAccountsInfoAndContext([pid,data,...keys],'finalized');
  const length=d?.data.subarray(45+39816,45+40136).some(Boolean)?40136:39816;
  const expected=length===40136?'1d8fbf24843873a66c30a84824a4ec4ac21a40b96d10a788be57fd49175d0a09':digest;
  if(!p?.executable||!p.owner.equals(loader)||!p.data.subarray(4).equals(data.toBuffer())||
     !d?.owner.equals(loader)||d.data.readUInt32LE()!==3||d.data.subarray(45+length).some(Boolean)||
     createHash('sha256').update(d.data.subarray(45,45+length)).digest('hex')!==expected)throw Error('version');
  const rows=[];
  for(let i=0;i<keys.length;i+=2){
    const [s,t]=accounts.slice(i,i+2);
    if(!s||!t)continue;
    inspect(pid,keys[i],keys[i+1],s,t);
    rows.push([String(keys[i]),String(keys[i+1]),s.data.toString('base64'),t.data.toString('base64')]);
  }
  return {digest:expected,slot:context.slot,asOf:Date.now(),rows};
}
function gallery(read=snapshot,now=Date.now){
  let last,pending,next=0;
  return async()=>{
    if(!pending&&now()>=next){
      pending=Promise.resolve().then(read).then(value=>{last=value;next=now()+15000},
        ()=>{next=now()+30000}).finally(()=>{pending=null});
    }
    await pending;
    if(!last||now()-last.asOf>120000)throw Error('unavailable');
    return last;
  };
}
function server(get=gallery()){
  return http.createServer(async(req,res)=>{
    res.setHeader('Access-Control-Allow-Origin','https://play-agon.onrender.com');
    res.setHeader('Content-Type','application/json');
    res.setHeader('Cache-Control','no-store');
    if(req.method!=='GET'||!['/healthz','/gallery'].includes(req.url)){res.writeHead(404);return res.end('{}')}
    if(req.url==='/healthz')return res.end('{"ok":true}');
    try{res.end(JSON.stringify(await get()))}
    catch{res.writeHead(503,{'Retry-After':'30'});res.end('{"error":"gallery unavailable"}')}
  });
}
if(require.main===module)server().listen(Number(process.env.PORT||8080),'0.0.0.0');
module.exports={gallery,server,snapshot};
