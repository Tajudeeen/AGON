const { readFileSync, writeFileSync, readdirSync } = require("node:fs");
const { join } = require("node:path");
const { replay } = require("./verify.cjs");
const { verifySettlement } = require("../program/settlement.cjs");
const folder = join(__dirname, "evidence");
const index = join(__dirname, "..", "index.html");
const captures = readdirSync(folder)
  .filter((name) => name.endsWith(".json"))
  .sort()
  .map(name => join(folder, name))
  .concat(join(__dirname, "..", "program", "raw.json"))
  .map((path) => {
    const data = JSON.parse(readFileSync(path));
    const { digest, sides } = replay(data);
    let checkedBytes;
    if (path.endsWith("raw.json")) {
      const {info, opening} = require("../program/local-match.json");
      const verified = verifySettlement({...info, data:Buffer.from(info.data,"hex")}, opening, data);
      checkedBytes = verified.matchedBytes;
    }
    return {
      checkedBytes,
      digest,
      sides,
      start: data.start,
      keys: [data.defender.signer, data.challenger.signer],
      slots: data.snapshots.map((s) => s.slot),
    };
  });
const {examples} = require("./basket_demo.cjs");
captures.push(...examples(require("./basket.json")));
if (!captures.length) throw Error("Missing evidence");
const marker =
  /\/\* BEGIN AGON CAPTURES \*\/[\s\S]*?\/\* END AGON CAPTURES \*\//;
const source = readFileSync(index, "utf8");
if (!marker.test(source)) throw Error("Missing marker");
writeFileSync(
  index,
  source.replace(
    marker,
    "/* BEGIN AGON CAPTURES */ const captures=" +
      JSON.stringify(captures) +
      "; /* END AGON CAPTURES */",
  ),
);

// Append a new window without renumbering any prior share or replay code.
// Ship the same integer arithmetic as the verifier in the single-file build.
const raw = require("../program/raw.json");
const {portfolio} = require("./verify.cjs");
const playable = /\/\* BEGIN AGON WINDOW \*\/[\s\S]*?\/\* END AGON WINDOW \*\//;
const html = readFileSync(index, "utf8");
if (!playable.test(html)) throw Error("Missing playable marker");
const prices = raw.snapshots.map(s => s.quotes.map(q => q.p));
const stamp = new Date(raw.start*1000).toUTCString().slice(5,-4);
const code = `/* BEGIN AGON WINDOW */
    const recordedId = tapes.length;
    tapes.push(${JSON.stringify([stamp,prices])});
    const total = a => a.reduce((x,y)=>x+y,0n);
    ${portfolio.toString()}
    /* END AGON WINDOW */`;
writeFileSync(index,html.replace(playable,()=>code));

// Mobile webviews do not uniformly support WebCrypto Ed25519.
const edMarker = /\/\* BEGIN AGON VERIFY \*\/[\s\S]*?\/\* END AGON VERIFY \*\//;
const current = readFileSync(index,"utf8");
if (!edMarker.test(current)) throw Error("Missing verifier marker");
const licenses = ["curves","hashes"].map(lib =>
  readFileSync(join(__dirname,"..","node_modules","@noble",lib,"LICENSE"),"utf8"));
const built = require("esbuild").buildSync({
  stdin:{resolveDir:join(__dirname,".."),contents:`
    import {ed25519} from "@noble/curves/ed25519";
    export function verify(sig,message,key) {
      const point=ed25519.Point.fromHex(key);
      return !point.isSmallOrder() && point.isTorsionFree() &&
        ed25519.verify(sig,message,key,{zip215:false});
    }`},
  write:false,bundle:true,minify:true,format:"iife",globalName:"agonEd",
  platform:"browser",target:"es2020"
});
writeFileSync(index,current.replace(edMarker,()=>"/* BEGIN AGON VERIFY */\n/*"+
  [...new Set(licenses)].join("\n")+"*/\n"+built.outputFiles[0].text+"/* END AGON VERIFY */"));

const titleMarker = /\/\* BEGIN TITLE EXAMPLE \*\/[\s\S]*?\/\* END TITLE EXAMPLE \*\//;
const page = readFileSync(index,"utf8");
if(!titleMarker.test(page)) throw Error("Missing local title marker");
const example = require("../program/title_review.cjs").review(require("../program/local-titles.json"));
writeFileSync(index,page.replace(titleMarker,()=>"/* BEGIN TITLE EXAMPLE */ const titleExample="+
  JSON.stringify(example)+"; /* END TITLE EXAMPLE */"));
