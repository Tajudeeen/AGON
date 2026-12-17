/* Browser and Node use the same instruction builders. */
function agonLoader(web3) {
  const {PublicKey, SystemProgram, TransactionInstruction, Transaction,
    SYSVAR_RENT_PUBKEY, SYSVAR_CLOCK_PUBKEY} = web3;
  const loader = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111");
  const u32 = n => [n & 255, (n>>>8)&255, (n>>>16)&255, n>>>24];
  const u64 = n => [...u32(n),0,0,0,0];
  const account = (pubkey,isWritable=false,isSigner=false) => ({pubkey,isWritable,isSigner});
  function instruction(keys,data) {
    return new TransactionInstruction({programId:loader,keys,data:Uint8Array.from(data)});
  }
  async function plan(payer, bytes, digest, rent) {
    const seed = "agon1-"+digest.slice(0,24);
    const bufferSeed = "b-"+seed;
    const program = await PublicKey.createWithSeed(payer, seed, loader);
    const buffer = await PublicKey.createWithSeed(payer, bufferSeed, loader);
    const [data] = PublicKey.findProgramAddressSync([program.toBuffer()],loader);
    const authority = account(payer,false,true);
    const create = (newAccountPubkey,seed,space,lamports) =>
      SystemProgram.createAccountWithSeed({fromPubkey:payer,basePubkey:payer,
        newAccountPubkey,seed,space,lamports,programId:loader});
    const init = new Transaction().add(
      create(buffer,bufferSeed,37+bytes.length,rent.buffer),
      instruction([account(buffer,true),authority],u32(0)));
    const writes=[];
    for(let offset=0;offset<bytes.length;offset+=900) {
      const part=bytes.slice(offset,offset+900);
      const tx=new Transaction().add(instruction([account(buffer,true),authority],
        [...u32(1),...u32(offset),...u64(part.length),...part]));
      writes.push({offset,part,tx});
    }
    const finish=new Transaction().add(create(program,seed,36,rent.program),
      instruction([account(payer,true,true),account(data,true),account(program,true),
        account(buffer,true),account(SYSVAR_RENT_PUBKEY),account(SYSVAR_CLOCK_PUBKEY),
        account(SystemProgram.programId),authority],[...u32(2),...u64(bytes.length)]));
    return {program,buffer,data,init,writes,finish};
  }
  // Each approval gets a fresh copy. Never pass the resumable plan to a wallet.
  function approval(tx,payer,blockhash) {
    const budget=web3.ComputeBudgetProgram;
    const request=new Transaction({feePayer:payer,recentBlockhash:blockhash}).add(
      budget.setComputeUnitLimit({units:400000}),
      budget.setComputeUnitPrice({microLamports:0}),
      ...tx.instructions);
    return Transaction.from(request.serialize({requireAllSignatures:false}));
  }
  function verifiedPacket(expected,signed) {
    // Parse the wire bytes with our SDK instead of trusting wallet object methods.
    const packet=Uint8Array.from(signed.serialize({requireAllSignatures:false,verifySignatures:false}));
    if(packet.length>1232||packet[0]!==1||packet.length!==65+expected.length||
       !expected.every((byte,i)=>packet[65+i]===byte))
      throw Error('Wallet changed the transaction. Check wallet fee settings and use the default fee. This batch was stopped.');
    const copy=Transaction.from(packet);
    if(!copy.verifySignatures())
      throw Error('Wallet signature failed verification. Unlock the required account and retry. This batch was stopped.');
    const canonical=copy.serialize();
    if(canonical.length!==packet.length||!canonical.every((byte,i)=>packet[i]===byte))
      throw Error("Unexpected packet encoding. This batch was stopped.");
    return packet;
  }
  return {loader,plan,approval,verifiedPacket};
}
if(typeof module!=='undefined')module.exports=agonLoader;
