// Offline experiment. The signature attests to the recorder's report, not RPC consensus.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash, generateKeyPairSync, randomUUID, sign, verify} = require('node:crypto');
const {addresses, decode} = require('./feeds.cjs');
const {score} = require('./verify.cjs');

const feeds = addresses.map(k => k.toBase58());
const rules = [[7,12,1],[21,8,1]];
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

// The verifier must pin this descriptor independently before accepting any reports.
function session(id, start, region, publicKey) {
  assert(publicKey.type === 'public' && publicKey.asymmetricKeyType === 'ed25519');
  assert(typeof id === 'string' && id.length && ['as','eu'].includes(region));
  assert(Number.isSafeInteger(start) && start > 0 && Number.isSafeInteger((start+91)*1000));
  const authority = publicKey.export({format:'der',type:'spki'}).toString('base64');
  const tag = hash(['AGON/recording-test/v1', id, start, region, authority, feeds, rules,
    {count:7, seconds:15, offset:150, latestSend:250, latestReceive:999}]);

  function prices(row, index) {
    assert(Number.isInteger(index) && index >= 0 && index < 7 && row.index === index, 'checkpoint');
    const due = start + 15*index;
    assert(row.offset === 150 && Number.isSafeInteger(row.sent) &&
      row.sent >= due*1000+150 && row.sent <= due*1000+250, 'send window');
    assert(!row.error && Number.isSafeInteger(row.received) &&
      row.received >= row.sent && row.received < (due+1)*1000, 'response window');
    assert(Number.isSafeInteger(row.slot) && row.slot > 0, 'slot');
    assert(Array.isArray(row.accounts) && row.accounts.length === 5, 'basket');
    return row.accounts.map((a,i) => {
      const {p,ts} = decode(a,i,due);
      assert(ts === due && BigInt(p) <= 10n**16n, 'price timestamp or range');
      return BigInt(p);
    });
  }
  function check(receipt, index) {
    const {message,signature} = receipt;
    assert(typeof message === 'string' && typeof signature === 'string' &&
      verify(null,Buffer.from(message),publicKey,Buffer.from(signature,'base64')), 'signature');
    const [binding,row] = JSON.parse(message);
    assert.equal(binding,tag,'session');
    return {slot:row.slot, values:prices(row,index)};
  }
  function filename(dir,index) {
    return path.join(dir,tag+'-'+index+'.json');
  }
  function retain(dir, row, secret) {
    const message = JSON.stringify([tag,row]);
    const receipt = {message,signature:sign(null,Buffer.from(message),secret).toString('base64')};
    check(receipt,row.index);
    const target = filename(dir,row.index);
    const tmp = target+'.'+randomUUID();
    fs.writeFileSync(tmp,JSON.stringify(receipt),{flag:'wx'});
    try {
      fs.linkSync(tmp,target); // No replacement, even with concurrent writers.
    } catch (e) {
      if(e.code !== 'EEXIST') throw e;
      assert.deepEqual(JSON.parse(fs.readFileSync(target)),receipt,'conflicting observation');
    } finally {
      fs.unlinkSync(tmp);
    }
  }
  function settle(receipts) {
    assert.equal(receipts.length,7,'incomplete');
    let last = 0;
    const tape = [];
    for(let i=0;i<7;i++) {
      const {slot,values} = check(receipts[i],i);
      assert(slot > last,'slot order');
      last = slot;
      tape.push(values);
    }
    const [a,b] = rules.map(r=>score(r,tape).final);
    return {tag, digest:hash(receipts), defender:a, challenger:b,
      winner:a===b?'draw':BigInt(a)>BigInt(b)?'defender':'challenger'};
  }
  function replay(dir) {
    return settle(Array.from({length:7},(_,i)=>JSON.parse(fs.readFileSync(filename(dir,i)))));
  }
  return {tag,retain,check,settle,replay};
}
module.exports = {session};

if(require.main === module) {
  const archive = JSON.parse(fs.readFileSync(process.argv[2] || path.join(__dirname,'schedule-samples.json')));
  assert.deepEqual(archive.feeds,feeds);
  const {publicKey,privateKey} = generateKeyPairSync('ed25519');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'agon-'));
  try {
    for(const {region,samples} of archive.runs) {
      const s = session('fixture',archive.start,region,publicKey);
      for(let i=0;i<7;i++) {
        const rows = samples.filter(r=>r.index===i && r.offset===150);
        try {
          assert.equal(rows.length,1,'missing or duplicate scheduled read');
          s.retain(dir,rows[0],privateKey);
        } catch(e) {
          if(e.code !== 'ERR_ASSERTION' && !/^(wrong account|layout or feed ID|invalid price)/.test(e.message)) throw e;
          console.log(region,'void at',i*15,'seconds',e.message);
          break;
        }
        if(i===6) {
          const result = s.replay(dir);
          assert.deepEqual(session('fixture',archive.start,region,publicKey).replay(dir),result);
          console.log(region,result);
        }
      }
    }
  } finally {fs.rmSync(dir,{recursive:true});}
}
