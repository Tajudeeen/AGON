"""Test a title match under the Hydra wire format in a private LiteSVM."""
import base64
import struct
import json
import subprocess
from solders.account import Account
from solders.instruction import Instruction, AccountMeta
from solders.pubkey import Pubkey


def exercise(vm,pid,hydra,cranker,s,t,duel,plans,holder,recipient,b,c,send,call,
             info,now,ref,doc,feeds,check,original):
    start=doc['start']
    now(start)
    live,interrupted=duel(b),duel(c)
    expected={}
    for match in (live,interrupted):
        create,trigger,tick=plans[match]
        assert create.program_id==trigger.program_id==hydra and tick.program_id==pid
        assert tick.data==bytes([3,1]) and len(tick.accounts)==8
        assert [k.pubkey for k in tick.accounts if k.is_writable]==[match]
        assert not any(k.is_signer or k.pubkey in (t,s) for k in tick.accounts)
        key=trigger.accounts[0].pubkey
        assert key==create.accounts[1].pubkey
        assert vm.get_account(match).data[584:]==bytes(key)
        assert len(create.data)==402
        assert struct.unpack_from('<QQQ',create.data,65)==(10100,100,96)
        expected[match]=key
        vm.set_account(key,Account(10_000_000,create.data+bytes(22),hydra))
    assert expected[live]!=expected[interrupted]

    def advance_slot(match,elapsed):
        key=expected[match]
        a=vm.get_account(key)
        buf=bytearray(a.data)
        struct.pack_into('<Q',buf,408,10000+100*elapsed)
        vm.set_account(key,Account(a.lamports,bytes(buf),hydra))

    _,trigger,tick=plans[live]
    initial=info(live)
    send([tick],error=31)
    send(call('checkpoint',live,0),error=1)
    send([trigger,tick],[cranker],50)
    advance_slot(live,1)
    send([trigger,Instruction(pid,bytes([2,0]),tick.accounts)],[cranker],49)
    # A second crank with the same template must fail AGON's own pin check.
    fake=Pubkey.new_unique()
    vm.set_account(fake,vm.get_account(expected[live]))
    wrong=Instruction(hydra,trigger.data,[AccountMeta(fake,False,True),*trigger.accounts[1:]])
    send([wrong,tick],[cranker],31)
    assert info(live)==initial
    assert vm.get_account(fake).data[416:]==bytes(8)
    print('Direct, legacy, early, altered action and wrong-crank attempts rejected')

    changes={live:[],interrupted:[]}
    for elapsed in range(1,97):
        now(start+elapsed)
        row=doc['snapshots'][min(elapsed//15,6)]
        for feed,account in zip(feeds,row['accounts'],strict=True):
            vm.set_account(Pubkey.from_string(feed),Account(10_000_000,
                base64.b64decode(account['data'][0]),Pubkey.from_string(account['owner'])))
        if elapsed==45:
            before=[info(m) for m in changes]
            send(call('transfer',s,t,holder.pubkey(),{'rev':2},recipient.pubkey()),[holder,recipient])
            check(recipient,'Owl',3)
            send(call('setCrest',s,t,holder.pubkey(),{'rev':3},3),[holder],25)
            send(call('setCrest',s,t,recipient.pubkey(),{'rev':3},3),[recipient])
            check(recipient,'Stag',4)
            assert before==[info(m) for m in changes]
        title=info(t)
        for m in changes:
            if (m==live and elapsed==30) or (m==interrupted and 45<=elapsed<=50):
                continue
            advance_slot(m,elapsed)
            before=info(m)
            send(plans[m][1:],[cranker])
            if info(m)!=before:
                changes[m].append(elapsed)
        assert info(s)==original and info(t)==title
    final=vm.get_account(live).data
    assert changes[live]==[1,15,31,45,60,75,90],changes
    assert changes[interrupted]==[1,15,30,51],changes
    assert vm.get_account(interrupted).data[:3]==bytes([3,3,0])
    assert final[:3]==bytes([2,7,['draw','defender','challenger'].index(ref['winner'])])
    for i,pos in enumerate([80,152]):
        assert int.from_bytes(final[pos:pos+8],'little')==int(ref['sides'][i]['final'])
    # One missed trigger remains runnable. Exhaust it without another state transition.
    send([trigger,tick],[cranker])
    send([trigger,tick],[cranker],50)
    assert vm.get_account(live).data==final
    for match,player,winner in [(live,b,ref['winner']),(interrupted,c,'void')]:
        create=plans[match][0]
        payload=dict(programId=pid,match=match,player=player.pubkey(),strategy=s,title=t,
            sponsor=create.accounts[0].pubkey,authority=Pubkey.from_bytes(create.data[33:65]),
            cranker=cranker.pubkey(),data=info(match)['data'])
        report=json.loads(subprocess.check_output(['node','verify_scheduled.cjs'],
            input=json.dumps(payload,default=str).encode()))
        assert report==dict(winner=winner,commitAccount=str(match))
    print('All 584 result bytes plus the 32-byte crank binding matched. Both SDK exit instructions target only their match.')
    print('Scheduled title duel settled at',changes[live], 'other duel void at 51s. Finite limit enforced.')
