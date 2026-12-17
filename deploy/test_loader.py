"""Simulate the complete wallet deployment with a disposable LiteSVM signer."""
import base64, json, subprocess
from pathlib import Path
from solders.litesvm import LiteSVM
from solders.pubkey import Pubkey
from solders.keypair import Keypair
from solders.transaction import Transaction
from solders.transaction_metadata import FailedTransactionMetadata

import sys
vm=LiteSVM()
if "--v9" in sys.argv:
    from solders.litesvm import FeatureSet
    vm=vm.with_feature_set(FeatureSet.all_enabled())
payer=Keypair()
vm.airdrop(payer.pubkey(),2_000_000_000)
path=Path(__file__).parent
binary=(path/'../program/agon.so').read_bytes()
fixture=json.loads(subprocess.check_output(['node',str(path/'fixture.cjs'),str(payer.pubkey()),
    str(vm.latest_blockhash()),str(vm.minimum_balance_for_rent_exemption(37+len(binary))),
    str(vm.minimum_balance_for_rent_exemption(36)),*sys.argv[1:]]))
for i,encoded in enumerate(fixture['messages']):
    tx=Transaction.from_bytes(base64.b64decode(encoded))
    tx.sign([payer],vm.latest_blockhash())
    result=vm.send_transaction(tx)
    if isinstance(result,FailedTransactionMetadata):
        raise RuntimeError(i,str(result))
program,data,buffer=[Pubkey.from_string(fixture[k]) for k in ('program','data','buffer')]
assert vm.get_account(program).executable
assert vm.get_account(program).data[4:]==bytes(data)
body=vm.get_account(data).data
assert body[12]==1 and body[13:45]==bytes(payer.pubkey())
assert body[45:]==binary
assert not vm.get_balance(buffer)
print('Verified',i+1,'transactions, executable program, authority, bytes and closed buffer')

if '--v9' in sys.argv:
    target=(path/'../program/agon_v9.so').read_bytes()
    plan=json.loads(subprocess.check_output(['node',str(path/'upgrade_fixture.cjs'),str(payer.pubkey()),
        str(vm.latest_blockhash()),str(vm.minimum_balance_for_rent_exemption(37+len(target)))]))
    for i,raw in enumerate(plan['messages']):
        vm.warp_to_slot(i+20)
        vm.expire_blockhash()
        tx=Transaction.from_bytes(base64.b64decode(raw))
        tx.sign([payer],vm.latest_blockhash())
        result=vm.send_transaction(tx)
        if isinstance(result,FailedTransactionMetadata):
            raise RuntimeError(i,str(result))
    body=vm.get_account(data).data
    assert body[12]==1 and body[13:45]==bytes(payer.pubkey()) and body[45:45+len(target)]==target and not any(body[45+len(target):])
    assert vm.get_account(program).executable and not vm.get_balance(Pubkey.from_string(plan['buffer']))
    print('V9 upgrade verified',i+1,'transactions',len(target),'bytes')
    from solders.account import Account
    # Match the observed finalized length rather than LiteSVM padding.
    old=vm.get_account(data)
    vm.set_account(data,Account(old.lamports,old.data[:45+len(target)],old.owner,old.executable,old.rent_epoch))
    assert (path/'releases/agon-v10.so').read_bytes()==(path/'../program/agon_v10.so').read_bytes()
    target=(path/'../program/agon_v10.so').read_bytes()
    plan=json.loads(subprocess.check_output(['node',str(path/'upgrade_fixture.cjs'),str(payer.pubkey()),
        str(vm.latest_blockhash()),str(vm.minimum_balance_for_rent_exemption(37+len(target))), "--v10"]))
    for i,raw in enumerate(plan['messages']):
        vm.warp_to_slot(i+100)
        vm.expire_blockhash()
        tx=Transaction.from_bytes(base64.b64decode(raw))
        tx.sign([payer],vm.latest_blockhash())
        result=vm.send_transaction(tx)
        if isinstance(result,FailedTransactionMetadata):
            raise RuntimeError(i,str(result))
    body=vm.get_account(data).data
    assert body[12]==1 and body[13:45]==bytes(payer.pubkey()) and body[45:45+len(target)]==target and not any(body[45+len(target):])
    assert vm.get_account(program).executable and not vm.get_balance(Pubkey.from_string(plan['buffer']))
    print('V10 upgrade verified',i+1,'transactions',len(target),'bytes')
