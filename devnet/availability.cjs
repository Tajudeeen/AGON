// Inspect recorded observations without making network requests.
const assert=require("node:assert/strict");
const {score}=require("./verify.cjs");
const {addresses,decode}=require("./feeds.cjs");

function summarize({start,feeds,runs}){
  assert.deepEqual(feeds,addresses.map(k=>k.toBase58()));
  assert(Number.isSafeInteger(start) && start>0);
  return runs.map(({region,samples})=>{
    assert.equal(samples.length,21);
    const matched=[0,0,0],missed=[],changed=[];
    const valid=[], tapes=[[],[],[]];
    for(let index=0;index<7;index++){
      const due=start+15*index;
      const paths=new Set();
      for(const [j,offset] of [150,650,1250].entries()){
        const row=samples[index*3+j];
        assert.equal(row.index,index);
        assert.equal(row.offset,offset);
        if(row.error)continue;
        assert(Number.isSafeInteger(row.slot)&&row.slot>0);
        assert(Number.isSafeInteger(row.sent)&&Number.isSafeInteger(row.received));
        assert(row.sent>=due*1000 && row.received>=row.sent);
        valid.push(row);
        const now=Math.floor(row.received/1000);
        if(now>due+5||row.accounts.length!==5)continue;
        let quotes;
        try {quotes=row.accounts.map((account,i)=>decode(account,i,now));}
        catch {continue;}
        if(!quotes.every(q=>q.ts===due && BigInt(q.p)<=10n**16n))continue;
        matched[j]++;
        tapes[j].push(quotes.map(q=>BigInt(q.p)));
        paths.add(JSON.stringify(quotes.map(q=>q.p)));
      }
      if(!paths.size)missed.push(index);
      if(paths.size>1)changed.push(index);
    }
    const a=valid[0],b=valid.at(-1);
    const slotsPerSecond=valid.length<2?null:
      Number(((b.slot-a.slot)*1000/(b.received-a.received)).toFixed(2));
    const outcomes=tapes.map(prices=>{
      if(prices.length!==7)return null;
      const defender=score([7,12,1],prices).final;
      const challenger=score([21,8,1],prices).final;
      const delta=BigInt(defender)-BigInt(challenger);
      return {defender,challenger,marginBp:Number(delta)/1e8,
        winner:delta===0n?"draw":delta>0n?"defender":"challenger"};
    });
    return {region,observations:valid.length,matched,missed,changed,slotsPerSecond,outcomes};
  });
}
module.exports={summarize};
if(require.main===module)
  console.log(JSON.stringify(summarize(JSON.parse(require("node:fs").readFileSync(process.argv[2])))));
