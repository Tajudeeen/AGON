// Fixed basket, indexed 584-byte matches. No signing or submission.
const assert=require('node:assert/strict');
const {PublicKey}=require('@solana/web3.js');
const sdk=require('@magicblock-labs/ephemeral-rollups-sdk');
const {checkDelegation,keeper}=require('./keeper.cjs');
const {verifySettlement}=require('./settlement.cjs');
const {validate}=require('./client.cjs');
const {addresses}=require('../devnet/feeds.cjs');

function initial(o){
  const b=Buffer.alloc(584);
  b[0]=1;
  b.set(new PublicKey(o.strategy).toBuffer(),8);
  b.set(new PublicKey(o.challenger).toBuffer(),40);
  b.writeBigUInt64LE(BigInt(o.start),72);
  assert.equal(o.rules.length,2);
  o.rules.forEach((rules,i)=>{
    validate(rules);
    const offset=80+72*i;
    for(let j=0;j<7;j++) b.writeBigUInt64LE(j<2?1000000000000n:200000000000n,offset+j*8);
    b.set(rules,offset+64);
  });
  return b;
}
function handoff(opening,validator){
  const o=structuredClone(opening); // JSON opening, as in local-match.json
  const match=new PublicKey(o.match),program=new PublicKey(o.program);
  const payer=new PublicKey(o.challenger);
  const record=sdk.delegationRecordPdaFromDelegatedAccount(match);
  const v=new PublicKey(validator);
  assert(!v.equals(PublicKey.default),'missing validator');
  const start=initial(o);
  let seeds=[];
  if(o.nonceHex!==undefined){
    assert(/^[0-9a-f]{64}$/.test(o.nonceHex),'invalid nonce');
    const derived=require('./pda.cjs').deriveMatch(program,payer,Buffer.from(o.nonceHex,'hex'));
    assert(derived.match.equals(match),'match seed mismatch');
    seeds=derived.seeds;
  }
  function owned(a){
    assert(a && a.owner.equals(program) && !a.executable && a.lamports>0,'match ownership');
    return {...a,address:match};
  }
  async function baseState(base,commitment,minContextSlot){
    const {context,value:[a,r]}=await base.getMultipleAccountsInfoAndContext(
      [match,record],{commitment,minContextSlot});
    assert(!r,'delegation still present');
    return {slot:context.slot,account:owned(a)};
  }
  return {
    async plan(base){
      const {account}=await baseState(base,'confirmed');
      assert(account.data.equals(start),'opening mismatch');
      // The owner must prepare the buffer and authorize this CPI.
      const delegate=seeds.length?require('./pda.cjs').delegateDerived(program,payer,seeds[2],v):null;
      return {requiresOwnerProgram:true,delegate,innerOnly:sdk.createDelegateInstruction(
        {payer,delegatedAccount:match,ownerProgram:program},{validator:v,seeds})};
    },
    async enter(base,er,budget){
      const delegation=await checkDelegation(base,match,v);
      const {value:[a,...feeds]}=await er.getMultipleAccountsInfoAndContext([match,...addresses],'confirmed');
      assert(owned(a).data.equals(start),'ER opening mismatch');
      assert(feeds.length===5 && feeds.every(f=>f&&!f.executable&&
        f.owner.equals(new PublicKey('PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd'))),'ER feeds unavailable');
      return {delegation,driver:keeper(o,budget)};
    },
    async exit(base,er,capture){
      const {slot}=await checkDelegation(base,match,v);
      const a=owned(await er.getAccountInfo(match,'confirmed'));
      const outcome=verifySettlement(a,o,capture);
      const bytes=Buffer.from(a.data);
      return {outcome,commit:sdk.createCommitAndUndelegateInstruction(payer,[match]),
        async confirm(){
          const restored=await baseState(base,'finalized',slot);
          assert(restored.account.data.equals(bytes),'returned bytes differ');
          return {slot:restored.slot,outcome:verifySettlement(restored.account,o,capture)};
        }};
    }
  };
}
module.exports={handoff,initial};
