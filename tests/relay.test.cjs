const test=require('node:test');
const assert=require('node:assert/strict');
const {gallery,server}=require('../relay/server.cjs');
test('gallery coalesces reads, backs off after failure and expires old data',async()=>{
  let now=10,calls=0;
  const get=gallery(async()=>{if(++calls>1)throw Error('offline');return {asOf:now,rows:[]}},()=>now);
  await Promise.all(Array.from({length:40},()=>get()));
  assert.equal(calls,1);
  now+=16000;
  assert.equal((await get()).asOf,10);
  await get();assert.equal(calls,2);
  now+=120000;
  await assert.rejects(get(),/unavailable/);
});
test('gallery rejects arbitrary queries and all submissions',async t=>{
  const s=server(async()=>({rows:[]}));
  await new Promise(ok=>s.listen(0,'127.0.0.1',ok));t.after(()=>s.close());
  const base='http://127.0.0.1:'+s.address().port;
  assert.equal((await fetch(base+'/gallery',{method:'POST'})).status,404);
  assert.equal((await fetch(base+'/gallery?method=sendTransaction')).status,404);
  assert.deepEqual(await (await fetch(base+'/gallery')).json(),{rows:[]});
});
test('preflight exposes only fixed reads, coalesces concurrent requests and expires',async t=>{
 let now=1,calls=0;
 const prepare=gallery(async()=>{if(++calls>1)throw Error('busy');return {asOf:now,slot:7}},()=>now,20000);
 const s=server(()=>{},prepare);
 await new Promise(ok=>s.listen(0,'127.0.0.1',ok));t.after(()=>s.close());
 const url='http://127.0.0.1:'+s.address().port+'/preflight';
 for(const r of await Promise.all(Array.from({length:8},()=>fetch(url))))assert.equal((await r.json()).slot,7);
 assert.equal(calls,1);
 assert.equal((await fetch(url+'?wallet=abc')).status,404);
 assert.equal((await fetch(url,{method:'POST'})).status,404);
 now+=21000;
 assert.equal((await fetch(url)).status,503);
});
