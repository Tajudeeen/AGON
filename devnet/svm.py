"""Execute both signature checks in a local Solana VM. Never sends to a cluster."""
import base64
import json
from pathlib import Path
import struct
import sys
from solders.instruction import Instruction
from solders.keypair import Keypair
from solders.litesvm import LiteSVM
from solders.pubkey import Pubkey
from solders.transaction import Transaction
from solders.transaction_metadata import FailedTransactionMetadata

ED = Pubkey.from_string('Ed25519SigVerify111111111111111111111111111')


def check_instruction(entry):
    msg = entry['message'].encode()
    public = bytes(Pubkey.from_string(entry['signer']))
    signature = base64.b64decode(entry['signature'], validate=True)
    assert len(signature) == 64
    header = struct.pack('<BB7H', 1, 0, 48, 65535, 16, 65535, 112, len(msg), 65535)
    return Instruction(ED, header + public + signature + msg, [])


def execute(vm, record, tamper=False):
    a, b = record['defender'], record['challenger']
    if tamper:
        a = dict(a, message=a['message']+' ')
    payer = Keypair()
    vm.airdrop(payer.pubkey(), 10000000)
    tx = Transaction.new_signed_with_payer([check_instruction(a), check_instruction(b)],
                                           payer.pubkey(), [payer], vm.latest_blockhash())
    outcome = vm.send_transaction(tx)
    if isinstance(outcome, FailedTransactionMetadata) != tamper:
        raise RuntimeError(str(outcome))
    if not tamper and not isinstance(vm.send_transaction(tx), FailedTransactionMetadata):
        raise RuntimeError('Duplicate transaction accepted')
    print('Tampered message rejected' if tamper else 'Both signatures accepted, duplicate transaction rejected')


if __name__ == '__main__':
    vm = LiteSVM()
    for path in sys.argv[1:]:
        data = json.loads(Path(path).read_text())
        execute(vm, data)
        execute(vm, data, True)
