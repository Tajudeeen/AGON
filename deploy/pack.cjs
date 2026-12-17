const fs=require('node:fs'),path=require('node:path');
const web3=require('@solana/web3.js');
const {plan}=require('./loader.js')(web3);
async function pack(){
 const payer=new web3.PublicKey(process.argv[2]);
 const bytes=fs.readFileSync(path.join(__dirname,'../program/agon.so'));
 const sha=require('node:crypto').createHash('sha256').update(bytes).digest('hex');
 // Do not create a signing page for a stale V7 binary left on disk.
 if(bytes.length<120||bytes.readUInt32LE(48)!==3||bytes.readUInt32LE(68)!==1||
    bytes.readBigUInt64LE(24)!==1n<<32n||bytes.readBigUInt64LE(80)!==1n<<32n)
   throw Error('Expected the AGON sBPF v3 build. Rebuild program/agon.so before packaging.');
 const {program}=await plan(payer,bytes,sha,{buffer:1,program:1});
 const folder=path.resolve(process.argv[3]);
 const mobile=process.argv[4]==='--mobile';
 if(mobile && fs.existsSync(folder) && fs.readdirSync(folder).length)
   throw Error('Choose an empty output directory for the mobile package.');
 fs.mkdirSync(folder,{recursive:true});
 const files=['app.js','loader.js','index.html'];
 if(!mobile)files.push('start.cjs','Launch.cmd','README.md');
 for(const name of files){
   const source=mobile && name!=='loader.js'?'mobile':'.';
   fs.copyFileSync(path.join(__dirname,source,name),path.join(folder,name));
 }
 const lib=path.dirname(require.resolve('@solana/web3.js'));
 fs.copyFileSync(path.join(lib,'index.iife.min.js'),path.join(folder,'web3.js'));
 fs.copyFileSync(path.join(lib,'../LICENSE'),path.join(folder,'web3-LICENSE'));
 fs.writeFileSync(path.join(folder,'agon.so'),bytes);
 fs.writeFileSync(path.join(folder,'config.js'),'const AGON = Object.freeze('+JSON.stringify({wallet:payer.toBase58(),sha,program:program.toBase58()})+');\n');
}
pack().catch(e=>{console.error(e);process.exitCode=1});
