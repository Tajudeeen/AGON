// Experimental local CPI consumer. v3 samples callback bytes directly, while
// the historical JS v2 draw model used a separate hash stream.
const {PublicKey,SystemProgram,SYSVAR_SLOT_HASHES_PUBKEY}=require('@solana/web3.js');
const scheduled=require('./scheduled_titles.cjs');
const {allocate}=require('./client.cjs');
const {catalog}=require('./draw.cjs');
const vrf=new PublicKey('Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz');
const queue=new PublicKey('Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh');
const size=656;
function open(o){
  const [,ix]=scheduled.open(o);
  const [identity]=PublicKey.findProgramAddressSync([Buffer.from('identity')],o.programId);
  ix.keys[2].isWritable=true;
  for(const pubkey of [identity,queue,SystemProgram.programId,SYSVAR_SLOT_HASHES_PUBKEY,vrf])
    ix.keys.push({pubkey,isSigner:false,isWritable:pubkey.equals(queue)});
  return [allocate(o.programId,o.player,o.match,size,o.rent),ix];
}
function select(bytes){
  if(bytes.length!==32)throw Error('expected 32 bytes');
  const pool=[...catalog],selected=[];
  for(const value of bytes){
    const n=pool.length;
    if(value>=256-256%n)continue;
    const j=value%n;
    selected.push(pool[j]);
    pool[j]=pool[0];
    pool.shift();
    if(selected.length===5)return selected;
  }
  throw Error('draw exhausted');
}
function plan(o,bytes){
  const basket=select(bytes);
  const schedule=scheduled.template({...o,drawFeeds:basket.map(a=>new PublicKey(a.address))});
  return {basket,...schedule};
}
module.exports={open,select,plan,size};
