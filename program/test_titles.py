"""Exercise the --titles binary through the client, using disposable local signers."""
import base64
import json
from pathlib import Path
import subprocess
import sys
from solders.account import Account
from solders.instruction import Instruction, AccountMeta
from solders.keypair import Keypair
from solders.litesvm import LiteSVM
from solders.pubkey import Pubkey
from solders.transaction import Transaction
from solders.transaction_metadata import FailedTransactionMetadata

vm = LiteSVM()
pid = Pubkey.new_unique()
v10='--v10' in sys.argv
v9='--v9' in sys.argv or v10
draw='--draw' in sys.argv or v9
if draw:
    import draw_keys as dk
    if v9: dk.production_id()
    pid=dk.program
    vm.add_program_from_file(dk.vrf,'test_only_vrf_v9.so' if v9 else 'test_only_vrf.so')
    vm.set_account(dk.queue,Account(10_000_000,bytes(192),dk.vrf))
scheduled='--scheduled' in sys.argv or draw
vm.add_program_from_file(pid, 'agon_v10.so' if v10 else 'agon_v9.so' if v9 else 'agon_draw.so' if draw else 'agon_titles_hydra.so' if scheduled else 'agon_titles.so')
sponsor,authority,cranker=[Keypair() for _ in range(3)]
plans={}
if scheduled:
    hydra=Pubkey.from_string('eHyd5BU8QffvHi4GnXwxrK4WpS7pM2x9UGKHBWii7mf')
    vm.add_program_from_file(hydra,'test_only_hydra.so')
    vm.airdrop(cranker.pubkey(),1_000_000_000)
payer, author, holder, next_holder, b, c = [Keypair() for _ in range(6)]
for k in [payer,author,holder,next_holder,b,c]:
    vm.airdrop(k.pubkey(), 1_000_000_000)
rent = vm.minimum_balance_for_rent_exemption
bridge = subprocess.Popen(['node','title_fixture.cjs'], text=True, stdin=subprocess.PIPE, stdout=subprocess.PIPE)

def call(op, *args):
    print(json.dumps(dict(op=op,args=[pid,*args]),default=str), file=bridge.stdin,flush=True)
    data = json.loads(bridge.stdout.readline())
    if op == 'inspect':
        return data
    return [Instruction(Pubkey.from_string(ix['program']),bytes.fromhex(ix['data']),
            [AccountMeta(Pubkey.from_string(m['pubkey']),m['isSigner'],m['isWritable'])
             for m in ix['keys']]) for ix in data]

def send(ixs, signers=(), error=None):
    vm.expire_blockhash()
    tx = Transaction.new_signed_with_payer(ixs,payer.pubkey(),[payer,*signers],vm.latest_blockhash())
    assert len(bytes(tx))<=1232
    result = vm.send_transaction(tx)
    if error is None:
        assert not isinstance(result,FailedTransactionMetadata),result
    else:
        assert isinstance(result,FailedTransactionMetadata) and f'custom program error: 0x{error:x}' in str(result), result

def create():
    sk,tk=Keypair(),Keypair()
    s,t=sk.pubkey(),tk.pubkey()
    ixs=call('issue',author.pubkey(),s,t,[7,12,1],dict(strategy=rent(72),title=rent(80)))
    send(ixs,[author,sk,tk])
    send(ixs[-1:],[author,sk,tk],6)
    return s,t

def info(address):
    a=vm.get_account(address)
    return dict(owner=str(a.owner),data=a.data.hex(),executable=a.executable)

def remove_signature(ixs):
    ix,=ixs
    keys=list(ix.accounts)
    keys[-1]=AccountMeta(keys[-1].pubkey,False,False)
    return [Instruction(pid,ix.data,keys)]

def now(t):
    clock=vm.get_clock()
    clock.unix_timestamp=t
    vm.set_clock(clock)

def duel(player,error=None,swap=False):
    match=Keypair()
    params=[player.pubkey(),s,other if swap else t,match.pubkey(),[21,8,1]]
    if scheduled:
        args=call('scheduled',*params,rent(616),sponsor.pubkey(),authority.pubkey(),cranker.pubkey())
        plans[match.pubkey()]=args[2:]
        args=args[:2]
    else:
        args=call('open',*params,rent(584))
    send(args,[player,match],error)
    if error is not None:
        assert vm.get_account(match.pubkey()) is None
    return match.pubkey()

s,t=create()
if draw:
    from draw_vm import exercise
    exercise(vm,hydra,cranker,s,t,author,b,c,sponsor,authority,send,call,info,now,rent,v9)
    bridge.stdin.close()
    assert bridge.wait(timeout=5)==0
    sys.exit(0)
_,other=create()
original=info(s)
history=[]
def check(person,crest,rev):
    assert info(s)==original
    got=call('inspect',s,t,original,info(t))
    assert got==dict(creator=original_author,holder=str(person.pubkey()),crest=crest,
                     revision=str(rev),rules=[7,12,1]),got
    history.append(info(t)['data'])

original_author=str(author.pubkey())
check(author,'Wolf',0)
now(1797424000)
duel(author,28)
duel(b,11,True)
send(call('setCrest',s,t,b.pubkey(),{'rev':0},1),[b],25)
send(call('setCrest',s,other,author.pubkey(),{'rev':0},1),[author],11)
change=call('transfer',s,t,author.pubkey(),{'rev':0},holder.pubkey())
send(remove_signature(change),[author],29)
assert info(t)['data']==history[0]
send(change,[author,holder])
check(holder,'Wolf',1)
send(call('setCrest',s,t,author.pubkey(),{'rev':1},1),[author],25)
send(change,[author,holder],25)
duel(author,12)
duel(holder,28)
del author
send(call('setCrest',s,t,holder.pubkey(),{'rev':1},2),[holder])
check(holder,'Owl',2)
stale=call('transfer',s,t,holder.pubkey(),{'rev':1},next_holder.pubkey())
send(stale,[holder,next_holder],26)
assert info(t)['data']==history[-1]
print('Title pair, wrong wallet, old holder, swapped title, consent and stale revision checks passed')

doc=json.loads(Path('raw.json').read_text())
feeds=json.loads(Path('feeds.json').read_text())
ref=json.loads(subprocess.check_output(['node','../devnet/verify.cjs','raw.json']))
if scheduled:
    from scheduled_vm import exercise
    exercise(vm,pid,hydra,cranker,s,t,duel,plans,holder,next_holder,b,c,send,call,
             info,now,ref,doc,feeds,check,original)
    bridge.stdin.close()
    assert bridge.wait(timeout=5)==0
    sys.exit(0)
matches=[]
for player,shift in [(b,0),(c,86400)]:
    now(doc['start']+shift)
    match=duel(player)
    for i,row in enumerate(doc['snapshots']):
        now(row['now']+shift)
        for feed,account in zip(feeds,row['accounts'],strict=True):
            raw=bytearray(base64.b64decode(account['data'][0]))
            raw[93:101]=(int.from_bytes(raw[93:101],'little')+shift).to_bytes(8,'little')
            vm.set_account(Pubkey.from_string(feed),Account(10_000_000,bytes(raw),Pubkey.from_string(account['owner'])))
        if not shift and i==3:
            before=info(match)
            send(call('transfer',s,t,holder.pubkey(),{'rev':2},next_holder.pubkey()),[holder,next_holder])
            check(next_holder,'Owl',3)
            assert info(match)==before
            send(call('setCrest',s,t,holder.pubkey(),{'rev':3},3),[holder],25)
            send(call('setCrest',s,t,next_holder.pubkey(),{'rev':3},3),[next_holder])
            check(next_holder,'Stag',4)
            duel(next_holder,28)
        send(call('checkpoint',match,i))
        assert info(s)==original and info(t)['data']==history[-1]
    final=vm.get_account(match).data
    send(call('checkpoint',match,6),error=13)
    assert vm.get_account(match).data==final
    assert final[:3]==bytes([2,7,['draw','defender','challenger'].index(ref['winner'])])
    assert final[8:40]==bytes(s) and final[40:72]==bytes(player.pubkey())
    for side,offset in enumerate([80,152]):
        assert int.from_bytes(final[offset:offset+8],'little')==int(ref['sides'][side]['final'])
    matches.append(dict(address=str(match),shift=shift,bytes=final.hex()))
assert matches[0]['address']!=matches[1]['address']
bridge.stdin.close()
assert bridge.wait(timeout=5)==0
print('Two distinct challengers, creator absent, transfer at 45s, both scores matched. Day two uses shifted timestamps.')
if '--export' in sys.argv:
    Path('local-titles.json').write_text(json.dumps(dict(program=str(pid),strategy=str(s),
        title=str(t),immutable=original['data'],history=history,matches=matches),indent=2)+'\n')
