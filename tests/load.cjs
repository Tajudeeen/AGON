const {gallery,server}=require('../relay/server.cjs');
const {verify}=require('../devnet/forward.cjs');
const sample=require('../devnet/forward-sample.json');
const assert=require('node:assert/strict');
function report(name,times){
  times.sort((a,b)=>a-b);
  console.log(name,times.length,'p50/p95 ms',...[.5,.95].map(p=>times[Math.ceil(times.length*p)-1].toFixed(3)));
}
let reads=0;
const http=server(gallery(async()=>{
  reads++;
  await new Promise(resolve=>setTimeout(resolve,20));
  return {asOf:Date.now(),rows:[]};
}));
http.listen(0,'127.0.0.1',async()=>{
  try{
    report('Local gallery burst',await Promise.all(Array.from({length:50},async()=>{
      const start=performance.now();
      const res=await fetch('http://127.0.0.1:'+http.address().port+'/gallery');
      assert.deepEqual((await res.json()).rows,[]);
      return performance.now()-start;
    })));
    assert.equal(reads,1);
    report('Sequential replay',Array.from({length:1000},()=>{
      const start=performance.now();
      verify(sample);
      return performance.now()-start;
    }));
  }finally{http.close()}
});
