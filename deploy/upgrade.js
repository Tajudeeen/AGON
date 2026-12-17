// V8 to V9 only. Upload seed is separate from the deployed program seed.
async function upgradePlan(web3,loaderApi,payer,bytes,digest,bufferRent){
  const {PublicKey,Transaction,TransactionInstruction,SystemProgram,SYSVAR_RENT_PUBKEY,SYSVAR_CLOCK_PUBKEY}=web3;
  const {plan,seedFor,loader}=loaderApi;
  const v8='fa24f483afd04e29001c67dcd8f61ef114aab1d331c64bca49e7613177790f23';
  const program=await PublicKey.createWithSeed(payer,seedFor(v8),loader);
  const [data]=PublicKey.findProgramAddressSync([program.toBytes()],loader);
  const {init,writes,buffer}=await plan(payer,bytes,digest,{buffer:bufferRent,program:1});
  const k=(pubkey,isWritable=false,isSigner=false)=>({pubkey,isWritable,isSigner});
  const tx=(keys,body)=>new Transaction().add(new TransactionInstruction({programId:loader,keys,data:Uint8Array.from(body)}));
  function extend(size){
    const n=10240;
    if(!Number.isInteger(size)||size<10208||size>=bytes.length)throw Error('Invalid capacity');
    return tx([k(data,true),k(program,true),k(SystemProgram.programId),k(payer,true,true)],
      [6,0,0,0,n&255,n>>8,0,0]);
  }
  const finish=tx([k(data,true),k(program,true),k(buffer,true),k(payer,true),k(SYSVAR_RENT_PUBKEY),
    k(SYSVAR_CLOCK_PUBKEY),k(payer,false,true)],[3,0,0,0]);
  return {program,data,buffer,init,writes,extend,finish,v8};
}
if(typeof module!=='undefined')module.exports=upgradePlan;
