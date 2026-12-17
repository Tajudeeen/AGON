"""VRF and Hydra wire rehearsal against explicitly simulated oracle and scheduler."""
import base64,json,struct,subprocess
from pathlib import Path
from solders.account import Account
from solders.keypair import Keypair
from solders.pubkey import Pubkey
from solders.instruction import AccountMeta,Instruction
import draw_keys as dk

def exercise(vm,hydra,cranker,s,t,author,b,c,sponsor,authority,send,call,info,now,rent):
    clock=Pubkey.from_string('SysvarC1ock11111111111111111111111111111111')
    record=json.loads(Path('../devnet/basket.json').read_text())
    start=record['start']
    meta=AccountMeta
    entropy=bytes([7,255,6,4,5,9]+[0]*26)
    def open_draw(player):
        k=Keypair()
        match=k.pubkey()
        args=[player.pubkey(),s,t,match,[21,8,1],rent(656),
                  sponsor.pubkey(),authority.pubkey(),cranker.pubkey()]
        send(call('draw',*args),[player,k])
        queue=vm.get_account(dk.queue).data
        assert queue==bytes([10])+bytes(7)+bytes(match)+bytes(dk.program)+struct.pack('<I',8)+b'AGONDRW1'+struct.pack('<I',2)+bytes(match)+bytes([0,1])+bytes(clock)+bytes(2)+struct.pack('<I',32)+bytes(match)
        assert vm.get_account(match).data[0]==4
        return match,args
    def response(match,seed=entropy):
        return Instruction(dk.vrf,seed,[meta(dk.queue,False,False),meta(dk.callback,False,False),
          meta(match,False,True),meta(clock,False,False),meta(dk.program,False,False)])
    now(start-2)
    first,_=open_draw(b)
    match,plan=open_draw(c)
    print('VRF CPI requested with the consumer PDA signer and exact SDK 0.20.1 wire bytes')
    send([response(first)],error=67)
    forged=Instruction(dk.program,b'AGONDRW1'+entropy+bytes(match),
          [meta(b.pubkey(),True,False),meta(match,False,True),meta(clock,False,False)])
    send([forged],[b],64)
    now(start)
    send([response(match)])
    initial=vm.get_account(match).data
    assert initial[0]==1 and initial[616:648]==entropy
    send([response(match,bytes(32))],error=66)
    assert initial==vm.get_account(match).data
    print('Scoped callback accepted. Wrong match, forged signer and second callback rejected.',list(initial[648:653]))

    # Build only after fulfillment from the persisted entropy, then run the
    # scheduled template against the eight-feed archive in its original order.
    create,trigger,tick=call('draw',*plan,list(initial[616:648]))
    crank=trigger.accounts[0].pubkey
    assert bytes(crank)==initial[584:616]
    assert initial[648:653]==bytes([7,0,6,3,5])
    for i,row in enumerate(record['snapshots']):
        now(row['now'])
        for account in row['accounts']:
            data=base64.b64decode(account['data'][0])
            vm.set_account(Pubkey.from_bytes(data[41:73]),Account(10_000_000,data,Pubkey.from_string(account['owner'])))
        if i==0:
            # Even if the scheduled action itself carries a different order,
            # the recorded draw remains authoritative.
            swapped=bytearray(create.data)
            x=136+2*33
            swapped[x:x+66]=swapped[x+33:x+66]+swapped[x:x+33]
            vm.set_account(crank,Account(10_000_000,bytes(swapped)+bytes(6)+struct.pack('<QQ',10100,0),hydra))
            keys=list(tick.accounts)
            keys[2],keys[3]=keys[3],keys[2]
            send([trigger,Instruction(dk.program,tick.data,keys)],[cranker],15)
            assert vm.get_account(match).data==initial
            vm.set_account(crank,Account(10_000_000,create.data+bytes(22),hydra))
        a=vm.get_account(crank)
        vm.set_account(crank,Account(a.lamports,a.data[:408]+struct.pack('<Q',10100+1500*i)+a.data[416:],hydra))
        send([trigger,tick],[cranker])
        state=vm.get_account(match).data
        assert state[1]==i+1 and state[584:]==initial[584:]
        for j,source in enumerate(initial[648:653]):
            raw=base64.b64decode(row['accounts'][source]['data'][0])
            assert state[224+40*i+8*j:232+40*i+8*j]==raw[73:81]
    replay=json.loads(subprocess.check_output(['node','-e',"""
      const {select}=require('./draw_client.cjs');
      const {simulateDraw}=require('./draw.cjs');
      const basket=select(Buffer.from(process.argv[1],'hex'));
      const draw={basket,rules:[[7,12,1],[21,8,1]]};
      console.log(JSON.stringify(simulateDraw(draw,require('../devnet/basket.json'))))
    """,entropy.hex()]))
    assert state[0]==2 and state[2]==['draw','defender','challenger'].index(replay['winner'])
    for i,offset in enumerate([80,152]):
        assert struct.unpack_from('<Q',state,offset)[0]==int(replay['sides'][i]['final'])
    payload=dict(programId=dk.program,player=c.pubkey(),match=match,strategy=s,title=t,
                 sponsor=sponsor.pubkey(),authority=authority.pubkey(),cranker=cranker.pubkey())
    subprocess.run(['node','-e',"""
      const assert=require('node:assert/strict');
      const {PublicKey}=require('@solana/web3.js');
      const {finishDraw}=require('./draw_exit.cjs');
      const tape=require('../devnet/basket.json');
      const o=Object.fromEntries(Object.entries(JSON.parse(process.argv[1])).map(([k,v])=>[k,new PublicKey(v)]));
      Object.assign(o,{defense:[7,12,1],rules:[21,8,1],start:BigInt(tape.start),
        currentSlot:10000n,intervalSlots:100n,iterations:96n,feeLimit:5000n,budget:480000n});
      const data=Buffer.from(process.argv[2],'hex'),entropy=Buffer.from(process.argv[3],'hex');
      const verify=()=>finishDraw(o,{address:o.match,owner:o.programId,executable:false,data},entropy,tape);
      assert(verify().commit.keys.at(-1).pubkey.equals(o.match));
      for(const pos of [0,40,80,224,584,616,648,655]){
        data[pos]^=1;assert.throws(verify,/settlement mismatch/);data[pos]^=1;
      }
      console.log('656 bytes matched. Tampering rejected before unsigned SDK exit.');
    """,json.dumps(payload,default=str),state.hex(),entropy.hex()],check=True)
    expire=Instruction(dk.program,bytes([6,0]),[meta(first,False,True),meta(clock,False,False)])
    send([expire],error=69)
    now(start+118)
    send([expire])
    assert vm.get_account(first).data[0]==3
    send([expire],error=69)
    timeout,_=open_draw(b)
    now(start+238)
    send([response(timeout)])
    assert vm.get_account(timeout).data[0]==3
    send([response(timeout)],error=66)
    print('All 35 selected prices and both scores matched. Feed swaps, missing and expired callbacks handled.')
