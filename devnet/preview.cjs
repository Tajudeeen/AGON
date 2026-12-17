const http=require('node:http');
const {readFileSync}=require('node:fs');
const {probe}=require('./duel_probe.cjs');
const host='127.0.0.1:8744';
let running=false;
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Frame-Options','DENY');
 const fail=status=>{res.writeHead(status);res.end('{}')};
 if(req.headers.host!==host)return fail(403);
 if(req.method==='GET'&&req.url==='/'){
   res.setHeader('Content-Type','text/html; charset=utf-8');
   return res.end(readFileSync(__dirname+'/../index.html','utf8').replace('id="devProbe" hidden','id="devProbe"'));
 }
 if(req.url!=='/simulate'||req.method!=='POST'||req.headers.origin!=='http://'+host||
    req.headers['content-type']!=='application/json')return fail(403);
 if(running)return fail(429);
 running=true;
 try{
   let body='';
   for await(const chunk of req){body+=chunk;if(body.length>256)return fail(413)}
   const {defense,rules}=JSON.parse(body);
   const result=await probe(defense,rules);
   res.setHeader('Content-Type','application/json');
   res.end(JSON.stringify(result));
 }catch(e){console.error(e.message);fail(502)}
 finally{running=false}
}).listen(8744,'127.0.0.1',()=>console.log('http://'+host));
