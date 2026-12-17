// Build unsigned instructions. The caller supplies wallet signatures, blockhash and fee payer.
const {
  PublicKey, TransactionInstruction, SystemProgram, SYSVAR_CLOCK_PUBKEY,
} = require("@solana/web3.js");
const feeds = require("./feeds.json").map((key) => new PublicKey(key));

function account(pubkey, isSigner = false, isWritable = false) {
  return {pubkey, isSigner, isWritable};
}
function instruction(programId, keys, data) {
  return new TransactionInstruction({programId, keys, data: Buffer.from(data)});
}
function validate(rules) {
  if (!Array.isArray(rules) || rules.length !== 3 ||
      !rules.every(x => Number.isInteger(x) && x >= 0 && x < 25) ||
      new Set(rules.map(x => Math.floor(x/5))).size !== 3) throw Error("invalid rules");
}
function allocate(programId, payer, target, space, rent) {
  if (!Number.isSafeInteger(rent) || rent <= 0) throw Error("supply rent exemption in lamports");
  return SystemProgram.createAccount({
    fromPubkey:payer, newAccountPubkey:target, lamports:rent, space, programId,
  });
}
function publish(programId, creator, strategy, rules, rent) {
  validate(rules);
  return [
    allocate(programId,creator,strategy,64,rent),
    instruction(programId,[account(strategy,true,true),account(creator,true)],[0,...rules]),
  ];
}
function challenge(programId, player, strategy, match, rules, rent) {
  validate(rules);
  return [
    allocate(programId,player,match,584,rent),
    instruction(programId,[account(match,true,true),account(strategy),account(player,true),
      account(SYSVAR_CLOCK_PUBKEY)],[1,...rules]),
  ];
}
function checkpoint(programId, match, index) {
  if (!Number.isInteger(index)||index<0||index>6) throw Error("invalid checkpoint");
  return instruction(programId,[account(match,false,true),account(SYSVAR_CLOCK_PUBKEY),
    ...feeds.map(k=>account(k))],[2,index]);
}
function result(info,programId) {
  if(!info.owner.equals(programId)||info.data.length!==584)throw Error('wrong account');
  const b=Buffer.from(info.data);
  if(b[0]!==2||b[1]!==7)throw Error(b[0]===3?'void':'unsettled');
  const sides=[80,152].map(offset=>({
    nanoUnits:b.readBigUInt64LE(offset),
    rules:[...b.subarray(offset+64,offset+67)],
    triggers:[...b.subarray(offset+67,offset+72)].map(r=>r===255?null:r),
  }));
  const [a,c]=sides.map(x=>x.nanoUnits);
  if(b[2] !== (a===c?0:a>c?1:2))throw Error('inconsistent outcome');
  return {sides,winner:['draw','defender','challenger'][b[2]],
    strategy:new PublicKey(b.subarray(8,40)),challenger:new PublicKey(b.subarray(40,72)),
    start:b.readBigUInt64LE(72),
    prices:Array.from({length:7},(_,i)=>feeds.map((_,j)=>b.readBigUInt64LE(224+40*i+8*j)))};
}
module.exports={publish,challenge,checkpoint,result,allocate,validate};
