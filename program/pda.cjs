const {PublicKey,TransactionInstruction,SystemProgram,SYSVAR_CLOCK_PUBKEY}=require('@solana/web3.js');
const {validate}=require('./client.cjs');

function deriveMatch(program,player,nonce){
  if(!Buffer.isBuffer(nonce)||nonce.length!==32)throw Error('expected 32-byte match nonce');
  const seeds=[Buffer.from('match'),player.toBuffer(),Buffer.from(nonce)];
  const [match,bump]=PublicKey.findProgramAddressSync(seeds,program);
  return {match,bump,seeds};
}

function openDerived(program,player,strategy,rules,nonce,rent){
  validate(rules);
  if(!Number.isSafeInteger(rent)||rent<=0)throw Error('invalid rent');
  const {match,bump}=deriveMatch(program,player,nonce);
  const data=Buffer.alloc(45);
  data.set([7,...rules]);
  data.set(nonce,4);
  data[36]=bump;
  data.writeBigUInt64LE(BigInt(rent),37);
  const keys=[match,strategy,player,SYSVAR_CLOCK_PUBKEY,SystemProgram.programId]
    .map((pubkey,i)=>({pubkey,isSigner:i===2,isWritable:i===0||i===2}));
  return {match,nonceHex:nonce.toString('hex'),instruction:new TransactionInstruction({programId:program,keys,data})};
}
module.exports={deriveMatch,openDerived};

// DLP's inner match signer comes from AGON invoke_signed, never the wallet.
function delegateDerived(program,player,nonce,validator){
  const sdk=require('@magicblock-labs/ephemeral-rollups-sdk');
  if(!validator||validator.equals(PublicKey.default))throw Error('missing validator');
  const {match,seeds}=deriveMatch(program,player,nonce);
  const inner=sdk.createDelegateInstruction({payer:player,delegatedAccount:match,
    ownerProgram:program},{validator,seeds});
  if(inner.data.length!==130)throw Error('unsupported SDK wire format');
  const keys=inner.keys.map((k,i)=>i===1?{...k,isSigner:false}:k);
  keys.push({pubkey:inner.programId,isSigner:false,isWritable:false});
  return new TransactionInstruction({programId:program,keys,data:Buffer.concat([Buffer.from([8]),inner.data])});
}
module.exports.delegateDerived=delegateDerived;
