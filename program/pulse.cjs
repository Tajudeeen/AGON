// Unsigned local recurring-tick experiment. No Hydra CPI or live authorization.
const {TransactionInstruction,PublicKey}=require("@solana/web3.js");
const {checkpoint}=require("./client.cjs");

function pulse(programId,match) {
  const {keys}=checkpoint(programId,match,0);
  return new TransactionInstruction({programId,keys,data:Buffer.from([3,1])});
}

function schedule({programId,match,currentSlot,intervalSlots,iterations,feeLimit,budget}) {
  const positive=n=>typeof n==="bigint" && n>0n && n<2n**64n;
  if(!positive(currentSlot)||!positive(intervalSlots)||!positive(iterations)||
     iterations>106n || currentSlot+intervalSlots*iterations >= 2n**64n)
    throw Error("invalid or unbounded slot schedule");
  if(!positive(feeLimit)||!positive(budget)||feeLimit*iterations>budget)
    throw Error("insufficient local fee budget");
  const instruction=pulse(programId,match);
  return {instruction,firstSlot:currentSlot+intervalSlots,intervalSlots,
    iterations,maximumFees:feeLimit*iterations};
}
module.exports={pulse,schedule};

// The VM harness requests one instruction, then reuses it without a cursor.
if(require.main===module){
  const [program,match]=process.argv.slice(2).map(x=>new PublicKey(x));
  // Fixture assumption only: 100 slots per second, starting one second later.
  const plan=schedule({programId:program,match,currentSlot:10000n,intervalSlots:100n,
    iterations:96n,feeLimit:5000n,budget:480000n});
  const ix=plan.instruction;
  console.log(JSON.stringify({iterations:Number(plan.iterations),program:ix.programId.toBase58(),data:ix.data.toString("hex"),
    keys:ix.keys.map(k=>[k.pubkey.toBase58(),k.isSigner,k.isWritable])}));
}
