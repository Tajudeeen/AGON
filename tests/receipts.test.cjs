const test = require('node:test');
const assert = require('node:assert/strict');
const {generateKeyPairSync} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {session} = require('../devnet/receipts.cjs');
const {start,runs} = require('../devnet/schedule-samples.json');
const {publicKey,privateKey} = generateKeyPairSync('ed25519');

function setup(t,run=runs[0]) {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'agon-test-'));
  t.after(()=>fs.rmSync(dir,{recursive:true}));
  const s = session('test',start,run.region,publicKey);
  const rows = run.samples.filter(r=>r.offset===150);
  const receipts = () => rows.map((_,i)=>JSON.parse(fs.readFileSync(path.join(dir,s.tag+'-'+i+'.json'))));
  return {dir,s,rows,receipts};
}

for(const run of runs) test(run.region+' retry reuses the original signed basket after restart',t=>{
  const {dir,s,rows,receipts} = setup(t,run);
  for(const r of rows) s.retain(dir,r,privateKey);
  const result = s.replay(dir);
  assert.equal(result.winner,run.region==='as'?'defender':'challenger');
  for(const r of rows) s.retain(dir,r,privateKey);
  assert.throws(()=>s.retain(dir,{...rows[0],slot:rows[0].slot+1},privateKey),/conflicting/);
  for(const r of run.samples.filter(r=>r.offset===650))
    assert.throws(()=>s.retain(dir,{...r,offset:150},privateKey),/send window/);
  assert.deepEqual(session('test',start,run.region,publicKey).replay(dir),result);
  const records = receipts();
  assert.throws(()=>s.settle(records.slice(1)),/incomplete/);
  records[1] = records[0];
  assert.throws(()=>s.settle(records),/checkpoint/);
});

test('receipts bind the recorder, match, region, time and raw account bytes',t=>{
  const {dir,s,rows,receipts} = setup(t);
  for(const r of rows) s.retain(dir,r,privateKey);
  const first = receipts()[0];
  for(const other of [
    session('other',start,runs[0].region,publicKey),
    session('test',start,runs[1].region,publicKey),
    session('test',start+1,runs[0].region,publicKey)
  ]) assert.throws(()=>other.check(first,0),/session/);
  const foreign = generateKeyPairSync('ed25519');
  assert.throws(()=>s.retain(dir,rows[0],foreign.privateKey),/signature/);
  const body = JSON.parse(first.message);
  body[1].accounts[0].data[0] += 'AA';
  assert.throws(()=>s.check({...first,message:JSON.stringify(body)},0),/signature/);
});

test('no substitution for late, absent, swapped or out-of-sequence readings',t=>{
  const {dir,s,rows} = setup(t);
  const first = rows[0];
  assert.throws(()=>s.replay(dir),/ENOENT/);
  assert.throws(()=>s.retain(dir,{...first,received:start*1000+1000},privateKey),/response/);
  assert.throws(()=>s.retain(dir,{...first,accounts:first.accounts.slice().reverse()},privateKey),/feed ID/);
  for(const r of rows) s.retain(dir,{...r,slot:first.slot},privateKey);
  assert.throws(()=>s.replay(dir),/slot order/);
});
