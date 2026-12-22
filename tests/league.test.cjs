const test=require('node:test'),assert=require('node:assert/strict');
const {rooms,total,standings}=require('../relay/league.cjs');
const {server}=require('../relay/server.cjs');
const rules=[1,13,21],ticket='f'.repeat(32);

test('shared ranks preserve every publication and ignore supplied scores',()=>{
 const rows=standings(['b','a','c'].map((strategy,i)=>({strategy,rules:i===2?[0,15,12]:rules,sum:'999'})));
 const entries=rows.filter(r=>r.strategy!=='c');
 assert.equal(entries[0].rank,entries[1].rank);
 assert.equal(entries[0].strategy,'a');
 assert.equal(entries[0].sum,'120999839679187');
 assert.throws(()=>standings([{strategy:'a',rules:[1,2,3]}]));
});
test('one seat, no opponent rules, expiry and retry after lost response',()=>{
 let clock=0;const room=rooms(()=>clock);
 try{
  const {id}=room.handle({action:'host',rules});
  const request={action:'join',rules:[12,22,8],id,ticket};
  assert.deepEqual(room.handle({action:'check',id}),{expires:600000,result:'waiting'});
  assert.throws(()=>room.handle({...request,rules:[0,1,4]}));
  const result=room.handle(request);
  assert.equal(new Set(result.windows).size,7);
  const diff=total(rules,result.windows)-total(request.rules,result.windows);
  assert.equal(result.result,diff===0n?'draw':diff>0n?'host':'guest');
  assert.deepEqual(Object.keys(result).sort(),['expires','result','windows']);
  assert.deepEqual(room.handle(request),result);
  assert.deepEqual(room.handle({action:'check',id}),result);
  assert.equal(room.handle({...request,ticket:'e'.repeat(32)}).error,'taken');
  clock=600000;
  assert.equal(room.handle(request).error,'expired');
 }finally{room.close()}
});
test('relay rejects wrong origins and oversized bodies and handles a draw',async()=>{
 const api=server(undefined,undefined,async()=>({rows:[]}));
 await new Promise(resolve=>api.listen(0,'127.0.0.1',resolve));
 try{
  const url='http://127.0.0.1:'+api.address().port;
  const post=(body,origin='https://play-agon.onrender.com')=>fetch(url+'/room',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await post({},'https://example.org')).status,403);
  assert.equal((await post({junk:'z'.repeat(400)})).status,413);
  const {id}=await (await post({action:'host',rules})).json();
  const reply=await (await post({action:'join',rules,id,ticket})).json();
  assert.equal(reply.result,'draw');
  assert.deepEqual(await (await fetch(url+'/league')).json(),{rows:[]});
 }finally{api.close()}
});
