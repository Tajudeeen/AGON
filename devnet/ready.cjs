// Read-only preflight. Random public keys stand in for challengers unless supplied.
const {Connection,PublicKey,Keypair,Transaction}=require('@solana/web3.js');
const {prepare}=require('../program/live.cjs');
const assert=require('node:assert/strict');
async function ready(strategy,title,region='as',challenger,keeper){
 assert(['as','eu','us'].includes(region),'unknown region');
 const base=new Connection(process.env.AGON_DEVNET_RPC||'https://api.devnet.solana.com','finalized');
 const er=new Connection('https://devnet-'+region+'.magicblock.app','confirmed');
 const identity=await fetch(er.rpcEndpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getIdentity'}),signal:AbortSignal.timeout(10000)});
 const validator=new PublicKey((await identity.json()).result.identity);
 const player=challenger?new PublicKey(challenger):Keypair.generate().publicKey;
 const operator=keeper?new PublicKey(keeper):Keypair.generate().publicKey;
 assert(!player.equals(operator),'separate operator required');
 const input={player,strategy:new PublicKey(strategy),title:new PublicKey(title),validator,
   sponsor:operator,authority:operator,cranker:operator,rules:[0,15,12]};
 const {ix,record,o}=await prepare(base,er,input);
 const [balance,funds,block]=await Promise.all([base.getBalance(player),er.getBalance(operator),base.getLatestBlockhash()]);
 const tx=new Transaction({feePayer:player,recentBlockhash:block.blockhash}).add(ix);
 const {value:fee}=await base.getFeeForMessage(tx.compileMessage());
 return {region,validator:String(validator),slot:record.slot,strategy,defense:record.defense,
   rent:o.rent,openingNetworkFee:fee,challengerLamports:challenger?balance:null,
   operatorLamports:keeper?funds:null,readOnly:true};
}
if(require.main===module)ready(...process.argv.slice(2)).then(console.log).catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={ready};
