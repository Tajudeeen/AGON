// Unsigned Hydra ephemeral instructions for the local pulse variant.
// Wire format: hydra-api 0.2.1 src/instruction.rs (one scheduled action).
const {PublicKey,TransactionInstruction,SYSVAR_INSTRUCTIONS_PUBKEY}=require("@solana/web3.js");
const {MAGIC_PROGRAM_ID,EPHEMERAL_VAULT_ID}=require("@magicblock-labs/ephemeral-rollups-sdk");
const {ER_HYDRA,crankAddress}=require("./keeper.cjs");
const {schedule}=require("./pulse.cjs");

const meta=(pubkey,isWritable=true,isSigner=false)=>({pubkey,isWritable,isSigner});
const ix=(keys,data)=>new TransactionInstruction({programId:ER_HYDRA,keys,data});

function hydraPlan(options) {
  const {programId,match,sponsor,authority,cranker}=options;
  const {crank,seed}=crankAddress(sponsor,match);
  const plan=schedule(options);
  const tick=plan.instruction;
  if(options.drawFeeds){
    if(!options.verifyTrigger||options.drawFeeds.length!==5)throw Error("invalid draw layout");
    tick.keys.splice(2,5,...options.drawFeeds.map(k=>meta(k,false)));
  }
  if(options.verifyTrigger)tick.keys.push(meta(SYSVAR_INSTRUCTIONS_PUBKEY,false));
  const fixed=[programId,crank,ER_HYDRA,MAGIC_PROGRAM_ID,EPHEMERAL_VAULT_ID,
    ...(options.verifyTrigger?[]:[SYSVAR_INSTRUCTIONS_PUBKEY]),...tick.keys.map(k=>k.pubkey)].map(k=>k.toBase58());
  if(new Set(fixed).size!==fixed.length || tick.keys.some(k=>k.isSigner))
    throw Error("conflicting scheduled metas");
  for(const key of [sponsor,authority,cranker]){
    if(key.equals(PublicKey.default)||fixed.includes(key.toBase58()))
      throw Error("invalid crank role");
  }
  if(!PublicKey.isOnCurve(cranker.toBytes()))throw Error("cranker must sign a transaction");
  const data=Buffer.alloc(101+35+tick.keys.length*33+tick.data.length);
  seed.copy(data,1);
  authority.toBuffer().copy(data,33);
  data.writeBigUInt64LE(plan.firstSlot,65);
  data.writeBigUInt64LE(plan.intervalSlots,73);
  data.writeBigUInt64LE(plan.iterations,81);
  // priority tip and compute override default to zero.
  data[101]=tick.keys.length;
  data.writeUInt16LE(tick.data.length,102);
  programId.toBuffer().copy(data,104);
  let offset=136;
  for(const key of tick.keys) {
    data[offset]=key.isWritable?2:0;
    key.pubkey.toBuffer().copy(data,offset+1);
    offset+=33;
  }
  tick.data.copy(data,offset);

  const system=[meta(EPHEMERAL_VAULT_ID),meta(MAGIC_PROGRAM_ID,false)];
  const create=ix([meta(sponsor,true,true),meta(crank),...system],data);
  const trigger=ix([meta(crank),meta(cranker,true,true),
    meta(SYSVAR_INSTRUCTIONS_PUBKEY,false)],Buffer.from([1]));
  const cancel=ix([meta(authority,true,true),meta(crank),meta(sponsor),...system],Buffer.from([2]));
  return {crank,create,execution:[trigger,tick],cancel,maximumFees:plan.maximumFees};
}
module.exports={hydraPlan};
