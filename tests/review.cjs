// Run all independent checks even if an earlier one fails.
const fs = require("node:fs");
const {spawnSync} = require("node:child_process");
const root = require("node:path").resolve(__dirname,"..");
const python = process.env.PYTHON || "python";
const checks = [
  ["Single-file module parity",process.execPath,["web/build.cjs","--check"]],
  ["Scheduled title duel in LiteSVM",python,["program/test_integration.py"]],
  ["Score, feeds, scheduling and instruction checks",process.execPath,["--test",...fs.readdirSync(__dirname)
      .filter(f=>f.endsWith(".test.cjs")).sort().map(f=>"tests/"+f)]],
  ["V10 wallet recovery",python,["tests/v9_mobile.py","--v10"]],
  ...["league","club","identity","onboarding","visitor","forward","arena","gallery","v9_mobile","mobile_package","judge_path","title_path","test","challenge","return_replay","evidence"].map(name=>[name,python,["tests/"+name+".py"]])
];
const report=[];
for (const [name,cmd,args] of checks) {
  const p=spawnSync(cmd,args,{cwd:root,encoding:"utf8",timeout:120000});
  if(p.status!==0) {
    console.error(p.error || p.stderr,p.stdout);
    process.exitCode=1;
  } else console.log(p.stdout.trim());
  report.push([name,p.status===0?"PASS":"FAIL"]);
}
console.table(report);
console.log("Outstanding manual evidence in docs/JUDGE-INTELLIGENCE.md");
console.log("Device signing | player interviews | asset control | live MagicBlock receipts | cross-day replay");
