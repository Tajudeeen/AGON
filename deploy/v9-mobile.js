// Loaded only by the dedicated local V9 package.
const sourceLength=AGON.current?39816:10208;
const sourceDigest=AGON.current?'d5a7941a50bd43278165bd8f949b9fa57436f916a73761a41f31ef9a2f739fa3':null;
const version=AGON.current?'V10':'V9';
async function inspectUpgrade(){
 const [p,d,b,wallet]=await rpc.getMultipleAccountsInfo([config.program,config.data,config.buffer,payer]);
 requireOK(p?.executable&&p.owner.equals(loader)&&p.data.readUInt32LE(0)===2&&
   equal(p.data.slice(4),config.data.toBytes())&&d?.owner.equals(loader)&&!d.executable&&
   d.data.readUInt32LE(0)===3&&d.data[12]===1&&equal(d.data.slice(13,45),payer.toBytes()),
   'Unexpected program or upgrade authority.');
 const payload=d.data.slice(45),capacity=payload.length;
 // A finalized upgrade can have exact executable length or zero padding.
 if(equal(payload.slice(0,programBytes.length),programBytes)&&!payload.slice(programBytes.length).some(Boolean)){
   requireOK(!b,'Unexpected upload buffer after upgrade.');
   ui('progress').value=ui('progress').max;
   ui('go').hidden=true;
   statusText(version+' verified on devnet. Program bytes, authority and closed buffer checked.');
   link('address',AGON.program);
   return {done:true};
 }
 const remaining=Math.max(0,Math.ceil((programBytes.length-capacity)/10240));
 requireOK(AGON.current?[39816,40928,50056].includes(capacity):capacity>=10208&&(capacity-10208)%10240===0&&capacity<=40928,'Unexpected storage size.');
 const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',payload.slice(0,sourceLength))),
   x=>x.toString(16).padStart(2,'0')).join('');
 requireOK(sha===(sourceDigest||config.v8)&&!payload.slice(sourceLength).some(Boolean),'Unexpected prior executable.');
 if(b)requireOK(!b.executable&&b.owner.equals(loader)&&b.data.length===37+programBytes.length&&
    b.data.readUInt32LE(0)===1&&b.data[4]===1&&equal(b.data.slice(5,37),payer.toBytes()),'Unexpected upload buffer.');
 const missing=config.writes.filter(w=>!b||!equal(b.data.slice(37+w.offset,37+w.offset+w.part.length),w.part));
 const count=missing.length+remaining+(b?1:2);
 ui('progress').value=ui('progress').max-count;
 return {capacity,remaining,buffer:b,missing,count,balance:wallet?.lamports||0,locked:d.lamports};
}
async function prepareUpgrade(sha){
 requireOK(payer.toString()===AGON.wallet,'Wrong wallet.');
 const capacity=sourceLength+10240*Math.ceil((programBytes.length-sourceLength)/10240);
 const buffer=await rpc.getMinimumBalanceForRentExemption(37+programBytes.length);
 const rent=await rpc.getMinimumBalanceForRentExemption(45+capacity);
 requireOK(buffer>0&&rent>0&&rent+buffer<750000000,'Unexpected rent quote.');
 config=await upgradePlan(solanaWeb3,agonLoader(solanaWeb3),payer,programBytes,sha,buffer);
 requireOK(config.program.toString()===AGON.program,'Program mismatch.');
 ui('progress').max=config.writes.length+2+(capacity-sourceLength)/10240;
 const s=await inspectUpgrade();
 if(s.done)return;
 const budget=Math.max(0,rent-s.locked)+(s.buffer?0:buffer)+s.count*5000;
 ui('estimate').textContent=fmt(budget)+' estimated peak additional funding · '+s.count+' transactions remaining';
 requireOK(s.balance>=budget,'Insufficient devnet SOL.');
 ui('mode').hidden=!provider.signAllTransactions;
 showNext(s);
}
function showNext(s){
 const ready=s.buffer&&!s.missing.length&&!s.remaining;
 ui('go').textContent=ready?'Review final '+version+' upgrade':'Prepare '+version+' storage and upload';
 ui('go').hidden=false;
 statusText(ready?'Upload verified. The next signature installs '+version+' at the same address.':'Previous version verified. Storage extensions cost devnet SOL. Final upgrade requires separate approval.');
}
async function deployUpgrade(){
 let s=await inspectUpgrade();
 if(s.done)return;
 if(s.buffer&&!s.missing.length&&!s.remaining){
   await submit([config.finish],'Upgrade to '+version);
   requireOK((await inspectUpgrade()).done,'Upgrade confirmation pending.');
   return;
 }
 while(s.remaining){
   const previous=s.capacity;
   await submit([config.extend(previous)],'Extend program storage by 10 KiB');
   s=await inspectUpgrade();
   requireOK(s.capacity===previous+10240,'Storage confirmation pending.');
 }
 if(!s.buffer)await submit([config.init],'Create '+version+' buffer');
 s=await inspectUpgrade();
 requireOK(s.buffer,'Buffer confirmation pending.');
 const size=provider.signAllTransactions&&!ui('small').checked?2:1;
 for(let i=0;i<s.missing.length;i+=size)
   await submit(s.missing.slice(i,i+size).map(w=>w.tx),'Upload '+version);
 s=await inspectUpgrade();
 requireOK(s.buffer&&!s.missing.length,'Upload incomplete.');
 showNext(s);
}
