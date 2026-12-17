// Bounded v1 checkpoint driver. Returns unsigned instructions only.
// Clock and account observations must come from the same ledger snapshot.
const { PublicKey } = require("@solana/web3.js");
const { DelegationStatus, DELEGATION_PROGRAM_ID,
  delegationRecordPdaFromDelegatedAccount, parseDelegationRecordAccount,
} = require("@magicblock-labs/ephemeral-rollups-sdk");
const {createHash} = require("node:crypto");
const {checkpoint, result} = require("./client.cjs");

// hydra-api 0.2.1 consts::ephemeral::ID. The JS SDK HYDRA_PROGRAM_ID is base-layer.
const ER_HYDRA = new PublicKey("eHyd5BU8QffvHi4GnXwxrK4WpS7pM2x9UGKHBWii7mf");
const key = value => new PublicKey(value);
const requireOK = (ok, reason) => { if (!ok) throw Error(reason); };

// A read-only prerequisite for an ER run. This is not a delegation instruction.
async function checkDelegation(connection, match, validator, size=584) {
  requireOK(size===584||size===616||size===656, "unsupported match layout");
  const address = key(match);
  const record = delegationRecordPdaFromDelegatedAccount(address);
  const {context, value:[target, info]} = await connection.getMultipleAccountsInfoAndContext(
    [address,record], "confirmed");
  requireOK(target && !target.executable && target.owner.equals(DELEGATION_PROGRAM_ID)
      && target.data.length === size && target.lamports > 0, "match not delegated");
  requireOK(info && info.owner.equals(DELEGATION_PROGRAM_ID) && !info.executable && info.data.length >= 40, "missing delegation record");
  const parsed = parseDelegationRecordAccount(info);
  requireOK(parsed.status === DelegationStatus.Delegated &&
    parsed.validator.equals(key(validator)), "wrong delegation or validator");
  return {slot:context.slot, record:record.toBase58(), validator:parsed.validator.toBase58()};
}

// Sponsor-bound Hydra ephemeral address. The SDK's shuttle helper uses
// different seeds. A future sponsor PDA must be able to sign the create CPI.
function crankAddress(sponsor, match) {
  const seed = createHash("sha256").update("agon:checkpoint:v1").update(key(match).toBuffer()).digest();
  const [crank,bump] = PublicKey.findProgramAddressSync(
    [Buffer.from("crank"),key(sponsor).toBuffer(),seed], ER_HYDRA);
  return {crank, seed, bump};
}

function keeper(opening, budget) {
  const {program,match,strategy,challenger} = Object.fromEntries(
    ["program","match","strategy","challenger"].map(k=>[k,key(opening[k])]));
  const start = opening.start;
  requireOK(Number.isSafeInteger(start) && start>0 && Number.isSafeInteger(start+105), "bad start");
  requireOK(Number.isInteger(budget) && budget>=1 && budget<=24, "bad attempt budget");
  const rules = opening.rules.map(list => {
    requireOK(list.length===3 && list.every(n=>Number.isInteger(n)&&n>=0&&n<25) &&
      new Set(list.map(n=>Math.floor(n/5))).size===3, "bad rules");
    return Buffer.from(list);
  });
  requireOK(rules.length===2,"expected two strategies");
  let lastTime=start-1, highest=0, lastSent=-1, terminal=null;
  const attempts = new Map();
  return function observe({now,address,owner,executable,data}) {
    requireOK(key(address).equals(match) && key(owner).equals(program) &&
      executable===false && Buffer.isBuffer(data) && data.length===584, "wrong match account");
    requireOK(data.subarray(8,40).equals(strategy.toBuffer()) &&
      data.subarray(40,72).equals(challenger.toBuffer()) &&
      data.readBigUInt64LE(72)===BigInt(start) &&
      rules.every((r,i)=>r.equals(data.subarray(144+72*i,147+72*i))), "opening mismatch");
    const [state,index] = data;
    requireOK(Number.isSafeInteger(now) && now>=start, "invalid clock");
    if (terminal) return terminal;
    if (now<lastTime || index<highest) return {kind:"stale"};
    if (state===2) {
      const decoded=result({owner:program,data}, program);
      return terminal={kind:"settled",winner:decoded.winner};
    }
    requireOK(index<=6 && data[2]===0 && (state===1||state===3), "invalid checkpoint state");
    if (state===3) return terminal={kind:"void",index};
    highest=index;
    lastTime=now;
    if (now>start+105 || !budget) return {kind:"recovery",index,reason:budget?"expired":"budget"};
    const due=start+index*15;
    const late=now>due+5;
    const kind=late?"requestVoid":"tick";
    const id=kind+index;
    const count=attempts.get(id)||0;
    if (now<due || now===lastSent || count>=3) return {kind:"wait",index};
    lastSent=now;
    attempts.set(id,count+1);
    budget--;
    return {kind,index,attempt:count+1,budget,ix:checkpoint(program,match,index)};
  };
}

module.exports={ER_HYDRA,keeper,checkDelegation,crankAddress};
