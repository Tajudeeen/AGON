const http=require('node:http'),path=require('node:path'),fs=require('node:fs');
const {spawn}=require('node:child_process');
const files=new Set(['index.html','web3.js','loader.js','config.js','app.js','agon.so']);
const server=http.createServer((req,res)=>{
 const file=req.url==='/'?'index.html':req.url.slice(1);
 if(!files.has(file)||req.method!=='GET'||req.headers.host!=='127.0.0.1:8743'){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Cache-Control':'no-store','Content-Type':file.endsWith('.js')?'application/javascript':file==='index.html'?'text/html; charset=utf-8':'application/octet-stream',
 'X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; connect-src 'self' https://api.devnet.solana.com wss://api.devnet.solana.com"});
 res.end(fs.readFileSync(path.join(__dirname,file)));
});
server.listen(8743,'127.0.0.1',()=>{
 const url='http://127.0.0.1:8743/';
 console.log('AGON deployment page • '+url+' • Press Ctrl+C to close');
 if(process.platform==='win32')spawn('explorer.exe',[url]);
});
