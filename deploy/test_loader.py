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
