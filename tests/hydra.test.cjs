const test=require("node:test");
const assert=require("node:assert/strict");
const {PublicKey,Keypair,Transaction,SYSVAR_INSTRUCTIONS_PUBKEY}=require("@solana/web3.js");
const {hydraPlan}=require("../program/hydra.cjs");
const key=n=>new PublicKey(Buffer.alloc(32,n));
const signer=Keypair.generate();
const input={programId:key(1),match:key(2),sponsor:key(3),authority:key(4),
  cranker:signer.publicKey,currentSlot:4100n,intervalSlots:100n,
  iterations:96n,feeLimit:5000n,budget:480000n};

test("ephemeral program and sponsor-bound address agree with solders",()=>{
  const {crank,create,cancel,execution:[trigger]}=hydraPlan(input);
  assert.equal(crank.toBase58(),"21MsWv2zdhvL1inpVsytZf8LudF6HPkMRzRhYvKxEmdz");
  for(const ix of [create,trigger,cancel])
    assert.equal(ix.programId.toBase58(),"eHyd5BU8QffvHi4GnXwxrK4WpS7pM2x9UGKHBWii7mf");
  assert.deepEqual(trigger.keys.map(k=>k.pubkey),[crank,input.cranker,SYSVAR_INSTRUCTIONS_PUBKEY]);
  assert.equal(trigger.data[0],1);
  assert.equal(cancel.data[0],2);
  assert(cancel.keys[0].isSigner&&cancel.keys[0].pubkey.equals(input.authority));
  assert(cancel.keys[2].pubkey.equals(input.sponsor));
});

test("serialized single-action template matches the compiled transaction",()=>{
  const {create,execution}=hydraPlan(input);
  const d=create.data;
  assert.equal(d[0],0);
  assert.deepEqual(d.subarray(33,65),input.authority.toBuffer());
  assert.deepEqual([65,73,81,89].map(i=>d.readBigUInt64LE(i)),[4200n,100n,96n,0n]);
  assert.equal(d.readUInt32LE(97),0);
  const tx=new Transaction({feePayer:input.cranker,recentBlockhash:key(9).toBase58()}).add(...execution);
  const message=tx.compileMessage();
  const ix=message.instructions[1];
  assert.deepEqual(d.subarray(104,136),message.accountKeys[ix.programIdIndex].toBuffer());
  assert.equal(d[101],ix.accounts.length);
  let pos=136;
  for(const i of ix.accounts){
    assert(!message.isAccountSigner(i));
    assert.equal(d[pos],message.isAccountWritable(i)?2:0);
    assert.deepEqual(d.subarray(pos+1,pos+33),message.accountKeys[i].toBuffer());
    pos+=33;
  }
  assert.equal(d.readUInt16LE(102),d.length-pos);
  assert.deepEqual(d.subarray(pos),execution[1].data);
  assert(tx.serialize({requireAllSignatures:false}).length<=1232);
});

test("conflicting accounts, unlimited schedules and missing authority fail",()=>{
  for(const patch of [{authority:PublicKey.default},{cranker:input.match},
    {sponsor:input.match},{iterations:0n},{budget:1n}])
    assert.throws(()=>hydraPlan({...input,...patch}));
});

test("same-second price paths reverse both results in the archived window",()=>{
  const {summarize}=require("../devnet/availability.cjs");
  const capture=require("../devnet/schedule-samples.json");
  const rows=summarize(capture);
  assert.deepEqual(rows.map(r=>r.region),["as","eu"]);
  for(const row of rows){
    assert.deepEqual(row.matched,[7,7,0]);
    assert.equal(row.changed.length,7);
    assert.notEqual(row.outcomes[0].winner,row.outcomes[1].winner);
    assert.equal(row.outcomes[2],null);
  }
  const altered=structuredClone(capture);
  altered.runs[0].samples[0].accounts[0].executable=true;
  assert.equal(summarize(altered)[0].outcomes[0],null);
});
