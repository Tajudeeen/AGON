"""Run the real owner program and a test DLP with a scoped PDA signer."""
import json, subprocess, hashlib
from solders.pubkey import Pubkey
from solders.account import Account
from solders.instruction import Instruction
from solders.keypair import Keypair

def exercise(vm,pid,strategy,send,meta,now,fixture,tick):
    doc=json.load(open("../devnet/evidence/01.json"))
    now(doc["start"])
    dlp=Pubkey.from_string('DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh')
    vm.add_program_from_file(dlp,'test_only_dlp.so')
    player=Keypair()
    p=player.pubkey()
    vm.airdrop(p,50_000_000)
    rent=vm.minimum_balance_for_rent_exemption(584)
    js="""
const {PublicKey}=require('@solana/web3.js');
const {openDerived,delegateDerived}=require('./pda.cjs');
const [pid,p,s,v]=process.argv.slice(1).map(k=>new PublicKey(k));
const nonce=Buffer.alloc(32,7);
const open=openDerived(pid,p,s,[21,8,1],nonce,RENT).instruction;
console.log(JSON.stringify([open,delegateDerived(pid,p,nonce,v)].map(ix=>[
  ix.data.toString('hex'),ix.keys.map(k=>[String(k.pubkey),k.isSigner,k.isWritable])])));
""".replace('RENT',str(rent))
    opening,delegate=json.loads(subprocess.check_output(['node','-e',js,str(pid),str(p),str(strategy),str(Pubkey.new_unique())]))
    def decode(pair):
        return Instruction(pid,bytes.fromhex(pair[0]),[meta(Pubkey.from_string(k),s,w) for k,s,w in pair[1]])
    op,ix=map(decode,[opening,delegate])
    m=op.accounts[0].pubkey
    send([op],[player])
    original=vm.get_account(m).data
    wrong=bytearray(ix.data)
    wrong[66]^=1
    send([Instruction(pid,bytes(wrong),ix.accounts)],[player],88)
    assert vm.get_account(m).data==original
    bad=list(ix.accounts)
    bad[3]=meta(Pubkey.new_unique(),False,True)
    send([Instruction(pid,ix.data,bad)],[player],89)
    bad=list(ix.accounts)
    bad[0]=meta(p,False,True)
    send([Instruction(pid,ix.data,bad)],[],87)
    assert vm.get_account(m).data==original
    send([ix],[player])
    assert vm.get_account(m).owner==dlp and vm.get_account(m).data==original
    assert not vm.get_account(ix.accounts[3].pubkey)
    send([ix],[player],86)
    # Simulate the external lifecycle at the DLP boundary.
    vm.set_account(m,Account(0,b'',Pubkey.default()))
    buf,bump=Pubkey.find_program_address([b'undelegate-buffer',bytes(m)],dlp)
    # Simulate ER ownership. The actual AGON binary scores all checkpoints.
    vm.set_account(m,Account(rent,original,pid))
    for i,row in enumerate(doc["snapshots"]):
        now(row["now"])
        fixture(row,0)
        tick(m,i)
    state=vm.get_account(m).data
    assert state[:3]==bytes([2,7,2])
    restore(vm,pid,send,dlp,ix,m,state,rent)

def restore(vm,pid,send,dlp,ix,m,state,rent):
    from solders.instruction import AccountMeta as meta
    buf,bump=Pubkey.find_program_address([b'undelegate-buffer',bytes(m)],dlp)
    vm.set_account(m,Account(0,b'',Pubkey.default()))
    vm.set_account(buf,Account(rent,bytes(state),dlp))
    cb=hashlib.sha256(b'global:process_undelegation').digest()[:8]+ix.data[13:98]
    record,rb=Pubkey.find_program_address([b'delegation',bytes(m)],dlp)
    vm.set_account(record,Account(rent*2,b'',Pubkey.default()))
    keys=[meta(m,False,True),meta(buf,False,True),meta(record,False,True),meta(Pubkey.default(),False,False)]
    send([Instruction(pid,cb,keys)],[],94)
    def invoke(target=m,payload=cb,err=None):
        wire=bytes(m)+bytes([bump,rb])+payload
        accounts=[meta(target,False,True),*keys[1:],meta(pid,False,False)]
        send([Instruction(dlp,wire,accounts)],[],err)
    vm.set_account(buf,Account(rent,state,pid))
    invoke(err=94)
    vm.set_account(buf,Account(rent,state,dlp))
    invoke(target=Pubkey.new_unique(),err=95)
    invoke(payload=cb[:-1]+b'X',err=96)
    invoke(payload=b'X'+cb[1:],err=93)
    assert not vm.get_account(m) or not vm.get_account(m).data
    vm.set_account(buf,Account(rent,state[:-1],dlp))
    invoke(err=94)
    vm.set_account(buf,Account(rent,state,dlp))
    invoke()
    assert vm.get_account(m).owner==pid and vm.get_account(m).data==bytes(state)
    assert vm.get_account(record).lamports==rent
    invoke(err=99)
    assert vm.get_account(m).data==bytes(state)
    print('DLP test double: SDK handoff, authenticated return, forged calls and retry checked')
