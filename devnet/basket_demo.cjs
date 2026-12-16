// Fixed test vectors for the historical viewer, never production entropy.
const {PublicKey} = require("@solana/web3.js");
const {createHash} = require("node:crypto");
const {registry,simulateDraw} = require("../program/draw.cjs");

function fixture(n) {
  const address=i=>new PublicKey(Buffer.alloc(32,i)).toBase58();
  const session=registry(address(1));
  const request=session.open({match:address(2),strategy:address(3),creator:address(4),
    challenger:address(5),rules:[[7,12,1],[21,8,1]],nonce:"01".repeat(32),slot:100,now:1000});
  const randomness=Buffer.alloc(32);
  randomness.writeUInt32LE(n);
  return session.consume({match:request.commitment.match,id:request.id,
    signer:request.identity,isSigner:true,randomness,now:1004});
}

function examples(record) {
  return [0,1,2].map(n=>{
    const draw=fixture(n);
    const {sides,winner}=simulateDraw(draw,record);
    return {
      digest:createHash("sha256").update(JSON.stringify(record)).digest("hex"),
      sides,winner,start:record.start,slots:record.snapshots.map(s=>s.slot),
      basket:draw.basket.map(a=>a.symbol),rules:draw.rules,
    };
  });
}
module.exports={examples,fixture};
if(require.main===module){
  const record=require("./basket.json");
  for(const row of examples(record))console.log(row.basket.join(" / "),row.winner,
    row.sides.map(s=>s.final).join(" vs "));
}
