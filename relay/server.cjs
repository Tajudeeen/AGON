// Public reads plus short-lived, unranked duels. No client-supplied RPC calls or signed bytes.
const http=require('node:http');
const {createHash}=require('node:crypto');
const {Connection,PublicKey}=require('@solana/web3.js');
const {inspect}=require('../program/titles.cjs');
const pid=new PublicKey('Eo1kHxpmJdswf9aMqUFqQWMB5oWTeGBt1fDfX2nZmRPV');
const loader=new PublicKey('BPFLoaderUpgradeab1e11111111111111111111111');
const [data]=PublicKey.findProgramAddressSync([pid.toBuffer()],loader);
const digest='d5a7941a50bd43278165bd8f949b9fa57436f916a73761a41f31ef9a2f739fa3';
async function connection(){
  const rpc=new Connection(process.env.AGON_DEVNET_RPC||'https://api.devnet.solana.com',{
    commitment:'finalized',disableRetryOnRateLimit:true,
    fetch:(url,options)=>fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(9000)})
  });
  if(await rpc.getGenesisHash()!=='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG')throw Error('cluster');
  return rpc;
}
// Only fixed public accounts and rent quotes. No request body, account or wallet input.
async function preflight(connect=connection){
 const rpc=await connect();
 const [{value:[p,d],context},rents]=await Promise.all([
  rpc.getMultipleAccountsInfoAndContext([pid,data],'finalized'),
  Promise.all([72,80].map(size=>rpc.getMinimumBalanceForRentExemption(size,'finalized')))
 ]);
 require('../program/live.cjs').verifyProgram(p,d);
 if(rents.some(n=>!Number.isSafeInteger(n)||n<=0||n>5000000))throw Error('invalid rent');
 return {asOf:Date.now(),slot:context.slot,genesis:'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',
  accounts:[p,d].map(({data,owner,executable,lamports,rentEpoch})=>({data:[data.toString('base64'),'base64'],owner:String(owner),executable,lamports,rentEpoch})),rents};
}
async function snapshot(){
  const rpc=await connection();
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
function gallery(read=snapshot,now=Date.now,maxAge=120000){
  let last,pending,next=0;
  return async()=>{
    if(!pending&&now()>=next){
      pending=Promise.resolve().then(read).then(value=>{last=value;next=now()+15000},
        ()=>{next=now()+30000}).finally(()=>{pending=null});
    }
    await pending;
    if(!last||now()-last.asOf>maxAge)throw Error('unavailable');
    return last;
  };
}
const {league,rooms}=require('./league.cjs');
function server(get=gallery(),prepare=gallery(preflight,Date.now,20000),board=gallery(async()=>league(await connection(),pid,data))){
  const privateRooms=rooms();
  const api=http.createServer(async(req,res)=>{
    res.setHeader('Access-Control-Allow-Origin','https://play-agon.onrender.com');
    res.setHeader('Content-Type','application/json');
    res.setHeader('Cache-Control','no-store');
    if(req.url==='/room'){
      if(req.headers.origin!=='https://play-agon.onrender.com'){res.writeHead(403);return res.end('{}')}
      if(req.method==='OPTIONS'){
        res.setHeader('Access-Control-Allow-Methods','POST');
        res.setHeader('Access-Control-Allow-Headers','Content-Type');
        res.writeHead(204);return res.end();
      }
      if(req.method!=='POST'||req.headers['content-type']!=='application/json'){res.writeHead(400);return res.end('{}')}
      try{
        let raw='';
        for await(const chunk of req){
          if(raw.length+chunk.length>384){res.writeHead(413);return res.end('{}')}
          raw+=chunk.toString();
        }
        const result=privateRooms.handle(JSON.parse(raw));
        return res.end(JSON.stringify(result));
      }catch{res.writeHead(400);return res.end('{"error":"invalid"}')}
    }
    if(req.method!=='GET'||!['/healthz','/gallery','/preflight','/league'].includes(req.url)){res.writeHead(404);return res.end('{}')}
    if(req.url==='/healthz')return res.end('{"ok":true}');
    try{res.end(JSON.stringify(await (req.url==='/league'?board():req.url==='/preflight'?prepare():get())))}
    catch{res.writeHead(503,{'Retry-After':'30'});res.end('{"error":"gallery unavailable"}')}
  });
  api.on('close',privateRooms.close);
  return api;
}
if(require.main===module)server().listen(Number(process.env.PORT||8080),'0.0.0.0');
module.exports={gallery,server,snapshot,preflight};
