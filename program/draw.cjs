// Local v2 request/callback model. A JavaScript signer flag is simulated,
// never an authorization boundary. v1's fixed-basket executable is unchanged.
const { createHash } = require("node:crypto");
const { PublicKey } = require("@solana/web3.js");
const { ids, feedAddress, decode } = require("../devnet/feeds.cjs");
const { score } = require("../devnet/verify.cjs");

const vrf = new PublicKey("Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz");
const queue = "Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh";
const catalog = Object.freeze(Object.entries({...ids,SUI:11,ADA:16,AVAX:18})
  .map(([symbol,id])=>Object.freeze({symbol,id,address:feedAddress(id).toBase58(),exponent:-8})));
const digest = (...parts) => parts.reduce((h,p)=>h.update(p),createHash("sha256")).digest();
const check = (ok,msg) => { if(!ok)throw Error(msg); };
const key = k => new PublicKey(k).toBase58();

function choose(request, randomness) {
  check(Buffer.isBuffer(randomness) && randomness.length===32, "expected 32 bytes");
  const pool = [...catalog];
  let bytes, offset=32, counter=0;
  for(let i=0;i<5;i++){
    const size=pool.length-i;
    let n;
    do {
      if(offset===32){
        bytes=digest("agon:draw:v2",Buffer.from(request,"hex"),randomness,Buffer.from([counter++]));
        offset=0;
      }
      n=bytes[offset++];
    } while(n>=256-256%size);
    const j=i+n%size;
    [pool[i],pool[j]]=[pool[j],pool[i]];
  }
  return Object.freeze(pool.slice(0,5));
}

// Caller supplies identities and rules already authenticated at match opening.
// This registry intentionally lasts one process only.
function registry(programId) {
  const program=key(programId);
  const [identity]=PublicKey.findProgramAddressSync(
    [Buffer.from("identity"),new PublicKey(program).toBuffer()],vrf);
  const pending=new Map();
  function open({match,strategy,creator,challenger,rules,nonce,slot,now}) {
    match=key(match);
    check(!pending.has(match),"match already requested");
    check(key(creator)!==key(challenger),"self challenge");
    check(Number.isSafeInteger(slot)&&slot>0&&Number.isSafeInteger(now)&&now>0&&
      Number.isSafeInteger(now+120),"clock");
    check(typeof nonce==="string" && /^[0-9a-f]{64}$/.test(nonce),"nonce");
    check(Array.isArray(rules)&&rules.length===2,"two strategies required");
    const frozen=Object.freeze(Array.from(rules, list=>{
      check(Array.isArray(list)&&list.length===3&&Array.from(list).every(n=>
        Number.isInteger(n)&&n>=0&&n<25)&&new Set(list.map(n=>Math.floor(n/5))).size===3,"rules");
      return Object.freeze([...list]);
    }));
    const commitment=Object.freeze({version:2,program,queue,match,strategy:key(strategy),
      creator:key(creator),challenger:key(challenger),rules:frozen,nonce,slot,now,catalog});
    const id=digest("agon:lock:v2",JSON.stringify(commitment)).toString("hex");
    pending.set(match,{id,commitment,status:"waiting"});
    return Object.freeze({id,commitment,identity:identity.toBase58(),
      callerSeed:digest("agon:request:v2",id).toString("hex"),expires:now+120});
  }
  function consume({match,id,signer,isSigner,randomness,now}) {
    const state=pending.get(key(match));
    check(state && state.id===id,"request mismatch");
    check(state.status==="waiting","request closed");
    check(isSigner===true && identity.equals(new PublicKey(signer)),"scoped callback signer");
    check(Number.isSafeInteger(now)&&now>=state.commitment.now,"clock");
    if(now>=state.commitment.now+120){
      state.status="expired";
      throw Error("callback expired");
    }
    const basket=choose(id,randomness);
    state.status="drawn";
    return Object.freeze({id,basket,rules:state.commitment.rules,randomness:randomness.toString("hex")});
  }
  return {open,consume};
}

// Offline only. Each sample holds all eight feeds in catalog order.
function simulateDraw(draw,record){
  const {start,snapshots}=record;
  check(Number.isSafeInteger(start)&&start>0&&snapshots.length===7,"incomplete tape");
  const indices=draw.basket.map(asset=>catalog.findIndex(c=>c.address===asset.address));
  check(indices.length===5&&new Set(indices).size===5&&!indices.includes(-1),"basket");
  const addresses=catalog.map(c=>new PublicKey(c.address));
  const previous=Array(8).fill(0);
  let lastSlot=0;
  const prices=[];
  for(const [i,row] of snapshots.entries()){
    const due=start+i*15;
    check(Number.isSafeInteger(row.slot)&&row.slot>lastSlot&&Number.isSafeInteger(row.now)
      &&row.now>=due&&row.now<=due+5&&row.accounts.length===8,"checkpoint");
    lastSlot=row.slot;
    prices.push(indices.map((j,k)=>{
      const {p,ts}=decode(row.accounts[j],j,row.now,addresses);
      const value=BigInt(p);
      check(ts>previous[j]&&value<=10n**16n,"feed continuity");
      previous[j]=ts;
      if(i){
        const before=prices[i-1][k];
        check(value<=2n*before&&before<=2n*value,"price jump");
      }
      return value;
    }));
  }
  const sides=draw.rules.map(rules=>score(rules,prices));
  const delta=BigInt(sides[0].final)-BigInt(sides[1].final);
  return {sides,winner:delta===0n?"draw":delta>0n?"defender":"challenger"};
}
module.exports={catalog,registry,simulateDraw};
