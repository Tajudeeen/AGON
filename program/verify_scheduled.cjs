// Verify a local VM export against the original capture, without contacting any endpoint.
const fs=require('node:fs');
const {PublicKey}=require('@solana/web3.js');
const {finish}=require('./scheduled_titles.cjs');
const input=JSON.parse(fs.readFileSync(0,'utf8'));
const {data, ...accounts}=input;
const keys=Object.fromEntries(Object.entries(accounts).map(([k,v])=>[k,new PublicKey(v)]));
const record=require('./raw.json');
const options={...keys,defense:[7,12,1],rules:[21,8,1],start:BigInt(record.start),
  currentSlot:10000n,intervalSlots:100n,iterations:96n,feeLimit:5000n,budget:480000n};
const info={address:keys.match,owner:keys.programId,executable:false,data:Buffer.from(data,'hex')};
const {outcome,commit}=finish(options,info,record);
console.log(JSON.stringify({winner:outcome.winner,commitAccount:commit.keys.at(-1).pubkey}));
