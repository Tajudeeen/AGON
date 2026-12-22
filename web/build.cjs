// Preserve file:// play and the single-page mobile distribution.
const fs=require('node:fs'),path=require('node:path');
const index=path.join(__dirname,'../index.html');
const before=fs.readFileSync(index,'utf8');
let html=before;
for(const name of ['club','league','arena','market','wallet','replay','scoring']){
 const start='// MODULE '+name+'\n',end='// END MODULE '+name+'\n';
 const parts=html.split(start);
 if(parts.length!==2||parts[1].split(end).length!==2)throw Error('Invalid markers for '+name);
 html=parts[0]+start+fs.readFileSync(path.join(__dirname,name+'.js'),'utf8')+end+parts[1].split(end)[1];
}
for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new (require("node:vm").Script)(script,{filename:"index.html"});
if(process.argv.includes('--check')){
 if(before!==html)throw Error('Rebuild with node web/build.cjs');
}else fs.writeFileSync(index,html);
