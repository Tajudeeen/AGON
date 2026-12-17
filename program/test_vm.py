"""Run actual Solana transactions against the compiled AGON program in LiteSVM."""
import json, struct, subprocess, sys
from pathlib import Path
from solders.litesvm import LiteSVM
from solders.pubkey import Pubkey
from solders.keypair import Keypair
from solders.account import Account
from solders.instruction import AccountMeta, Instruction
from solders.transaction import Transaction
from solders.transaction_metadata import FailedTransactionMetadata
from solders.system_program import create_account, CreateAccountParams

vm = LiteSVM()
pid = Pubkey.new_unique()
pulse_mode = '--pulse' in sys.argv
locked = '--slot-lock' in sys.argv
derived='--pda' in sys.argv
vm.add_program_from_file(pid, 'agon_pda.so' if derived else 'agon_slot.so' if locked else ('agon_pulse.so' if pulse_mode else 'agon.so'))
payer = Keypair()
vm.airdrop(payer.pubkey(), 1_000_000_000)
feeds = list(map(Pubkey.from_string,json.loads(Path('feeds.json').read_text())))
oracle = Pubkey.from_string('PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd')
clock = Pubkey.from_string('SysvarC1ock11111111111111111111111111111111')
costs = []

def send(ix, signers=(), error=None):
    vm.expire_blockhash()
    tx = Transaction.new_signed_with_payer(ix, payer.pubkey(), [payer,*signers],vm.latest_blockhash())
    result=vm.send_transaction(tx)
    if error is not None:
        assert isinstance(result,FailedTransactionMetadata) and f'custom program error: 0x{error:x}' in str(result),result
    else:
        assert not isinstance(result,FailedTransactionMetadata),result
        costs.append(result.compute_units_consumed())

def create(k,size):
    return create_account(CreateAccountParams(from_pubkey=payer.pubkey(),to_pubkey=k.pubkey(),
           space=size,owner=pid,lamports=vm.minimum_balance_for_rent_exemption(size)))

def meta(key,sign=False,write=False):
    return AccountMeta(key,sign,write)

def now(t):
    c=vm.get_clock()
    c.unix_timestamp=t
    vm.set_clock(c)

def open_match(player, error=None, rules=(21,8,1)):
    if derived:
        vm.airdrop(player.pubkey(),20_000_000)
        nonce=bytes(Pubkey.new_unique())
        address,bump=Pubkey.find_program_address([b'match',bytes(player.pubkey()),nonce],pid)
        rent=vm.minimum_balance_for_rent_exemption(584)
        data=bytes([7,*rules])+nonce+bytes([bump])+struct.pack('<Q',rent)
        keys=[meta(address,False,True),meta(strategy),meta(player.pubkey(),True,True),
              meta(clock),meta(Pubkey.default())]
        send([Instruction(pid,data,keys)],[player],error)
        if error:
            assert vm.get_account(address) is None
        else:
            assert vm.get_account(address).owner==pid
            send([Instruction(pid,data,keys)],[player],81)
        return address
    k=Keypair()
    send([create(k,592 if locked else 584),Instruction(pid,bytes([1,*rules]),[
        meta(k.pubkey(),True,True),meta(strategy),meta(player.pubkey(),True),meta(clock)])],[player,k],error)
    return k.pubkey()

def tick(m,i,err=None,keys=feeds):
    send([Instruction(pid,bytes([2,i]),[meta(m,False,True),meta(clock),*map(meta,keys)])],error=err)

def fixture(row,shift=0):
    # Reconstitute only checked fields from captures. No network or provider signatures.
    for key,quote in zip(feeds,row['quotes']):
        buf=bytearray(134)
        buf[40]=1
        buf[41:73]=bytes(key)
        struct.pack_into('<Q',buf,73,int(quote['p']))
        struct.pack_into('<q',buf,93,quote['ts']+shift)
        vm.set_account(key,Account(10_000_000,bytes(buf),oracle))

creator=Keypair()
store=Keypair()
strategy=store.pubkey()
def publish(rules):
    return Instruction(pid,bytes([0,*rules]),[meta(strategy,True,True),meta(creator.pubkey(),True)])
send([create(store,64),publish([7,9,1])],[store,creator],6)
send([create(store,64),publish([7,12,1])],[store,creator])
send([publish([7,12,1])],[store,creator],6)
original=vm.get_account(strategy).data
assert original[:4]==bytes([1,7,12,1])
now(1797424000)
open_match(creator,12)
if derived and "--handoff" in sys.argv:
    from handoff_vm import exercise
    exercise(vm,pid,strategy,send,meta,now,fixture,tick)
del creator,store

if locked:
    from slot_vm import exercise
    exercise(vm, pid, feeds, open_match, send)
    sys.exit(0)

if pulse_mode:
    from pulse_vm import exercise
    exercise(vm, pid, strategy, feeds, open_match, send, now)
    sys.exit(0)

for index in [1,2]:
    path=Path(f'../devnet/evidence/0{index}.json')
    doc=json.loads(path.read_text())
    reference=json.loads(subprocess.check_output(['node','../devnet/verify.cjs',str(path)]))
    shift=(index-1)*86400
    now(doc['start']+shift)
    match=open_match(Keypair())
    for i,row in enumerate(doc['snapshots']):
        now(row['now']+shift)
        fixture(row,shift)
        if i==0:
            tick(match,1,13)
            tick(match,0,15,feeds[::-1])
            fixture(row,shift-10)
            tick(match,0,19)
            fixture(row,shift)
        tick(match,i)
        state=vm.get_account(match).data
        tick(match,i,13)
        assert vm.get_account(match).data==state
        if i==0:tick(match,1,14)
        if i:
            for z,side in enumerate(reference['sides']):
                offset=80+z*72
                expected=side['final'] if i==6 else side['steps'][i-1]['value']
                assert struct.unpack_from('<Q',state,offset)[0]==int(expected)
                if i<6:
                    rule=side['steps'][i-1]['rule']
                    assert state[offset+67+i-1]==(255 if rule is None else rule)
    assert state[:3]==bytes([2,7,['draw','defender','challenger'].index(reference['winner'])])
    assert vm.get_account(strategy).data==original
    print('match',index,reference['winner'],'all decisions and values match, simulated shift',shift)
m=open_match(Keypair())
now(vm.get_clock().unix_timestamp+6)
tick(m,0)
assert vm.get_account(m).data[0]==3
tick(m,0,13)
print('void and retry checks passed. Peak successful transaction CU',max(costs))

# Compare additional bounded rule lists across seeded synthetic paths with
# the independent Python scorer. Prices deliberately vary in scale.
import random
sys.path.insert(0,str(Path('../devnet').resolve()))
from crosscheck import compute
rng=random.Random(855)
for case in range(50):
    start=1800000000+case*100
    now(start)
    rules=[5*k+rng.randrange(5) for k in rng.sample(range(5),3)]
    m=open_match(Keypair(),rules=rules)
    prices=[[4395990541692,137017499999,5526998137,73400611,4357423]]
    for i in range(7):
        stamp=start+15*i
        now(stamp)
        if i:
            prices.append([x*(10000+rng.randint(-50,50))//10000 for x in prices[-1]])
        fixture({'quotes':[dict(p=p,ts=stamp) for p in prices[-1]]})
        tick(m,i)
    state=vm.get_account(m).data
    for z,side_rules in enumerate(([7,12,1],rules)):
        ref=compute(prices,side_rules)
        off=80+72*z
        assert struct.unpack_from('<Q',state,off)[0]==int(ref['final'])
        assert list(state[off+67:off+72])==[255 if row['rule'] is None else row['rule'] for row in ref['steps']]
print('50 synthetic matches, 100 final balances and 500 decisions verified')

# Use complete captured bytes when available. Run with a fresh VM clock on the
# recorded time axis. The replay is local and does not attest RPC provenance.
import base64
path=Path('raw.json')
if path.exists():
    record=json.loads(path.read_text())
    reference=json.loads(subprocess.check_output(['node','../devnet/verify.cjs',str(path)]))
    now(record['start'])
    # Two challengers start together. One misses the middle checkpoint.
    # Neither the strategy keypair nor the creator is available here.
    player=Keypair()
    m=open_match(player)
    second=Keypair()
    other=open_match(second, rules=(0, 6, 12))
    assert m != other
    opening=dict(program=str(pid), strategy=str(strategy), challenger=str(player.pubkey()),
                 match=str(m), start=record['start'], rules=[[7,12,1],[21,8,1]])
    alternate=dict(opening,match=str(other),challenger=str(second.pubkey()),
                   rules=[[7,12,1],[0,6,12]])
    del player,second
    bridge=subprocess.Popen(['node','keeper_fixture.cjs'], text=True,
                            stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    def observe(context,expected,drop=False):
        address=Pubkey.from_string(context['match'])
        account=vm.get_account(address)
        observed=dict(now=vm.get_clock().unix_timestamp,address=str(address),
                      data=account.data.hex(),owner=str(account.owner),executable=account.executable)
        print(json.dumps(dict(opening=context,observation=observed)),file=bridge.stdin,flush=True)
        decision=json.loads(bridge.stdout.readline())
        assert decision['kind']==expected,decision
        if 'data' in decision and not drop:
            accounts=[meta(Pubkey.from_string(k),sign,write) for k,sign,write in decision['keys']]
            assert all(not a.is_signer for a in accounts)
            send([Instruction(Pubkey.from_string(decision['program']),
                              bytes.fromhex(decision['data']),accounts)])
        return decision
    void_state=None
    for index,row in enumerate(record['snapshots']):
        now(row['now'])
        for key,account in zip(feeds,row['accounts'],strict=True):
            owner=Pubkey.from_string(account['owner'])
            raw=base64.b64decode(account['data'][0],validate=True)
            vm.set_account(key,Account(10_000_000,raw,owner,account['executable']))
        before=vm.get_account(other).data
        if index==2:
            assert observe(opening,'tick',drop=True)['attempt']==1
            observe(opening,'wait')
            now(row['now']+1)
        assert observe(opening,'tick')['attempt']==(2 if index==2 else 1)
        if index<6:
            observe(opening,'wait')
        assert vm.get_account(other).data==before
        settled=vm.get_account(m).data
        if index<3:
            observe(alternate,'tick')
            tick(other,index,13)
        elif index==4:
            observe(alternate,'requestVoid')
            void_state=vm.get_account(other).data
            assert void_state[:3]==bytes([3,3,0])
            tick(other,3,13)
        if void_state:
            assert vm.get_account(other).data==void_state
        assert vm.get_account(m).data==settled
        assert vm.get_account(strategy).data==original
    assert observe(opening,'settled')['winner']==reference['winner']
    assert observe(alternate,'void')['index']==3
    bridge.stdin.close()
    assert bridge.wait(timeout=10)==0
    print('keeper: one dropped transaction retried, players absent after open')
    tick(m,6,13)
    assert vm.get_account(m).data==settled
    print('overlapping challenges: one settled, one void at 45s, duplicate ticks rejected')
    account=vm.get_account(m)
    info=dict(address=str(m),owner=str(account.owner),executable=account.executable,
              data=account.data.hex())
    verified=json.loads(subprocess.check_output(
        ['node','settlement.cjs',str(path)],
        input=json.dumps(dict(info=info,opening=opening)).encode()))
    assert verified['matchedBytes']==584
    print('independent settlement verification',verified)
    decoded=json.loads(subprocess.check_output(['node','-e',"""
const {result}=require('./client.cjs');
const {PublicKey}=require('@solana/web3.js');
const owner=new PublicKey(process.argv[1]);
const data=Buffer.from(process.argv[2],'hex');
console.log(JSON.stringify(result({owner,data},owner),(_,v)=>typeof v==='bigint'?String(v):v));
""",str(pid),vm.get_account(m).data.hex()]))
    assert decoded['prices']==[[q['p'] for q in row['quotes']] for row in record['snapshots']]
    assert decoded['winner']==reference['winner']
    for actual,ref in zip(decoded['sides'],reference['sides']):
        assert actual['nanoUnits']==ref['final']
        assert actual['triggers']==[s['rule'] for s in ref['steps']]
    print('full oracle bytes, client decode and independent replay matched',decoded['winner'])

    # Export only public identifiers and the finalized local account bytes.
    if '--export' in sys.argv:
        Path("local-match.json").write_text(json.dumps(
            dict(opening=opening,info=info),indent=2)+"\n")
