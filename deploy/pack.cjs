const fs=require('node:fs'),path=require('node:path');
const web3=require('@solana/web3.js');
const {plan}=require('./loader.js')(web3);
async function pack(){
 const payer=new web3.PublicKey(process.argv[2]);
 const current=process.argv.includes('--v10');
 const upgrade=current||process.argv.includes('--v9');
 const previous='fa24f483afd04e29001c67dcd8f61ef114aab1d331c64bca49e7613177790f23';
 const bytes=fs.readFileSync(path.join(__dirname,current?'releases/agon-v10.so':upgrade?'../program/agon_v9.so':'../program/agon.so'));
 const sha=require('node:crypto').createHash('sha256').update(bytes).digest('hex');
 if(current&&sha!=='1d8fbf24843873a66c30a84824a4ec4ac21a40b96d10a788be57fd49175d0a09')throw Error('V10 release hash mismatch');
 // Do not create a signing page for a stale V7 binary left on disk.
 if(bytes.length<120||bytes.readUInt32LE(48)!==3||bytes.readUInt32LE(68)!==1||
    bytes.readBigUInt64LE(24)!==1n<<32n||bytes.readBigUInt64LE(80)!==1n<<32n)
   throw Error('Expected the AGON sBPF v3 build. Rebuild program/agon.so before packaging.');
 const {program}=await plan(payer,bytes,upgrade?previous:sha,{buffer:1,program:1});
 const folder=path.resolve(process.argv[3]);
 const mobile=process.argv[4]==='--mobile';
 if(upgrade&&(!mobile||String(program)!=='Eo1kHxpmJdswf9aMqUFqQWMB5oWTeGBt1fDfX2nZmRPV'))throw Error('Expected V8 authority and mobile package');
 if(mobile && fs.existsSync(folder) && fs.readdirSync(folder).length)
   throw Error('Choose an empty output directory for the mobile package.');
 fs.mkdirSync(folder,{recursive:true});
 const files=['app.js','loader.js','index.html'];
 if(!mobile)files.push('start.cjs','Launch.cmd','README.md');
 for(const name of files){
   const source=mobile && name!=='loader.js'?'mobile':'.';
   fs.copyFileSync(path.join(__dirname,source,name),path.join(folder,name));
 }
 if(upgrade){
   for(const name of ['upgrade.js','v9-mobile.js'])fs.copyFileSync(path.join(__dirname,name),path.join(folder,name));
   const index=path.join(folder,'index.html');
   const html=fs.readFileSync(index,'utf8').replace('· V8','· V9').replace('Deploy AGON · sBPF v3','Upgrade AGON to V9')
     .replace(/A verified V7.*?buffer\.<\/p>/,'V9 replaces the fixed-basket interface. Existing V8 records do not migrate. Three storage extensions precede the resumable upload. Buffer rent returns to your wallet after upgrade.</p>')
     .replace('max="14"','max="'+(2+Math.ceil(bytes.length/900)+Math.ceil((bytes.length-10208)/10240))+'"')
     .replace('<script src="/app.js?v=8">','<script src="/upgrade.js"></script><script src="/v9-mobile.js?rev=2"></script><script src="/app.js?v=9">');
   fs.writeFileSync(index,current?html.replaceAll('V9','V10').replaceAll('V8','V9').replace('V10 replaces the fixed-basket interface. Existing V9 records do not migrate. Three storage extensions precede the resumable upload.', 'V10 accepts the new oracle layout. V9 strategies stay valid. One storage extension may be needed.').replace('?v=9','?v=10').replace('rev=2','rev=10'):html);
   if(current){
     const app=path.join(folder,'app.js');
     fs.writeFileSync(app,fs.readFileSync(app,'utf8').replace('/?v=9','/?v=10'));
   }
 }
 const lib=path.dirname(require.resolve('@solana/web3.js'));
 fs.copyFileSync(path.join(lib,'index.iife.min.js'),path.join(folder,'web3.js'));
 fs.copyFileSync(path.join(lib,'../LICENSE'),path.join(folder,'web3-LICENSE'));
 fs.writeFileSync(path.join(folder,'agon.so'),bytes);
 fs.writeFileSync(path.join(folder,'config.js'),'const AGON = Object.freeze('+JSON.stringify({...(upgrade?{upgrade,previous,current}:{}),wallet:payer.toBase58(),sha,program:program.toBase58()})+');\n');
}
pack().catch(e=>{console.error(e);process.exitCode=1});
