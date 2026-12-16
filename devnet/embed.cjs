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
