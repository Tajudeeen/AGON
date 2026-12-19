// Public Solana simulation only. Generates no signatures and sends no transactions.
const {Connection,PublicKey,Keypair,Transaction,VersionedTransaction,SystemProgram}=require('@solana/web3.js');
const {randomBytes}=require('node:crypto');
const assert=require('node:assert/strict');
const {issue}=require('../program/titles.cjs');
const {open,programId}=require('../program/v9.cjs');
const {deriveMatch}=require('../program/pda.cjs');
const {verifyProgram}=require('../program/live.cjs');
const payer=new PublicKey('H5EK5Kns1kQkjnCHj5R24xYYYdkPb2EVmM9vHbRFrMY1');
async function probe(){
 const c=new Connection('https://api.devnet.solana.com','finalized');
 assert.equal(await c.getGenesisHash(),'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG');
 const loader=new PublicKey('BPFLoaderUpgradeab1e11111111111111111111111');
 const [d]=PublicKey.findProgramAddressSync([programId.toBuffer()],loader);
 const accounts=await c.getMultipleAccountsInfo([programId,d]);
 verifyProgram(...accounts);
 const [a,b,rent]=await Promise.all([72,80,656].map(n=>c.getMinimumBalanceForRentExemption(n)));
 const [strategy,title,player,sponsor]=Array.from({length:4},()=>Keypair.generate().publicKey);
 const nonce=randomBytes(32),{match}=deriveMatch(programId,player,nonce);
 const tx=new Transaction({feePayer:payer,recentBlockhash:PublicKey.default.toBase58()});
 tx.add(...issue(programId,payer,strategy,title,[7,12,1],{strategy:a,title:b}),
 SystemProgram.transfer({fromPubkey:payer,toPubkey:player,lamports:rent+100000000}),
 open({strategy,title,player,sponsor,match,programId,rent,rules:[21,8,1]},nonce));
 const packet=tx.serialize({requireAllSignatures:false});
 const time=performance.now();
 const {context,value}=await c.simulateTransaction(VersionedTransaction.deserialize(packet),{sigVerify:false,replaceRecentBlockhash:true,
   accounts:{encoding:'base64',addresses:[strategy,title,match].map(String)}});
 if(value.err)throw Error(JSON.stringify([value.err,value.logs?.slice(-12)]));
 const [s,t,m]=value.accounts.map(x=>{assert.equal(x.owner,String(programId));return Buffer.from(x.data[0],'base64')});
 assert(s.length===72&&s.subarray(40).equals(title.toBuffer())&&t.length===80&&t.subarray(8,40).equals(strategy.toBuffer()));
 assert(m.length===656&&m[0]===4&&m.subarray(8,40).equals(strategy.toBuffer())&&m.subarray(40,72).equals(player.toBuffer()));
 assert(value.logs.some(l=>l.includes('Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz success')));
 return {simulationOnly:true,program:String(programId),slot:context.slot,simulationMs:Math.round(performance.now()-time),
 packetBytes:packet.length,units:value.unitsConsumed,rentLamports:{strategy:a,title:b,match:rent},matchState:'awaiting callback',logs:value.logs};
}
if(require.main===module)probe().then(x=>console.log(JSON.stringify(x,null,2))).catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={probe};
