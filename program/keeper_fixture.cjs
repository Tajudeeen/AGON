// Local LiteSVM bridge. There is no network transport or signing key here.
const {createInterface} = require("node:readline");
const {keeper} = require("./keeper.cjs");
const drivers = new Map();
createInterface({input:process.stdin}).on("line", line => {
  const {opening, observation} = JSON.parse(line);
  if (!drivers.has(opening.match)) drivers.set(opening.match, keeper(opening,24));
  const {ix,...decision} = drivers.get(opening.match)({
    ...observation, data:Buffer.from(observation.data,"hex"),
  });
  if (ix) {
    decision.program=ix.programId.toBase58();
    decision.data=ix.data.toString("hex");
    decision.keys=ix.keys.map(k=>[k.pubkey.toBase58(),k.isSigner,k.isWritable]);
  }
  console.log(JSON.stringify(decision));
});
