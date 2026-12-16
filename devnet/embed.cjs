const { readFileSync, writeFileSync, readdirSync } = require("node:fs");
const { join } = require("node:path");
const { replay } = require("./verify.cjs");
const folder = join(__dirname, "evidence");
const index = join(__dirname, "..", "index.html");
const captures = readdirSync(folder)
  .filter((name) => name.endsWith(".json"))
  .sort()
  .map((name) => {
    const data = JSON.parse(readFileSync(join(folder, name)));
    const { digest, sides } = replay(data);
    return {
      digest,
      sides,
      start: data.start,
      keys: [data.defender.signer, data.challenger.signer],
      slots: data.snapshots.map((s) => s.slot),
    };
  });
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
