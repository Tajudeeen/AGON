// For the separate --titles binary only. All builders are unsigned.
const {PublicKey,TransactionInstruction}=require('@solana/web3.js');
const {allocate,validate,challenge}=require('./client.cjs');
const crests=['Wolf','Viper','Owl','Stag'];
const meta=(pubkey,isSigner=false,isWritable=false)=>({pubkey,isSigner,isWritable});
function build(programId,keys,data){
  const addresses=keys.map(k=>k.pubkey.toBase58());
  if(new Set(addresses).size!==addresses.length) throw Error('duplicate title role');
  return new TransactionInstruction({programId,keys,data:Buffer.from(data)});
}
function issue(programId,creator,strategy,title,rules,rent){
  validate(rules);
  return [
    allocate(programId,creator,strategy,72,rent.strategy),
    allocate(programId,creator,title,80,rent.title),
    build(programId,[meta(strategy,true,true),meta(title,true,true),meta(creator,true)],[0,...rules])
  ];
}
function update(programId,strategy,title,holder,revision,crest,recipient){
  if(typeof revision!=='bigint'||revision<0n||revision>=2n**64n-1n) throw Error('invalid revision');
  const data=Buffer.alloc(10);
  data.writeBigUInt64LE(revision,2);
  const accounts=[meta(title,false,true),meta(strategy),meta(holder,true)];
  if(recipient){
    data[0]=5;
    accounts.push(meta(recipient,true));
  }else{
    if(!Number.isInteger(crest)||crest<0||crest>=crests.length) throw Error('invalid crest');
    data.set([4,crest]);
  }
  return build(programId,accounts,data);
}
const setCrest=(pid,s,t,holder,revision,crest)=>update(pid,s,t,holder,revision,crest);
function transfer(pid,s,t,holder,revision,recipient){
  if(!recipient)throw Error('missing recipient');
  return update(pid,s,t,holder,revision,0,recipient);
}
function open(pid,player,strategy,title,match,rules,rent){
  const [create,ix]=challenge(pid,player,strategy,match,rules,rent);
  return [create,build(pid,[...ix.keys,meta(title)],ix.data)];
}
function inspect(pid,strategy,title,s,t){
  const read=(info,length,version)=>{
    if(!info?.owner.equals(pid)||info.executable!==false||info.data.length!==length||info.data[0]!==version)
      throw Error('unexpected account');
    return Buffer.from(info.data);
  };
  const a=read(s,72,2),b=read(t,80,1);
  if(!a.subarray(40).equals(title.toBuffer())||!b.subarray(8,40).equals(strategy.toBuffer()))
    throw Error('title mismatch');
  const rules=[...a.subarray(1,4)];
  validate(rules);
  if(!crests[b[1]]) throw Error('invalid crest');
  return {rules,creator:new PublicKey(a.subarray(8,40)),holder:new PublicKey(b.subarray(40,72)),
    crest:crests[b[1]],revision:b.readBigUInt64LE(72)};
}
module.exports={issue,transfer,setCrest,open,inspect};
