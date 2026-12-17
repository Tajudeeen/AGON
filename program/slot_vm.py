"""Compare exact slot policy with the recorded same-second price paths."""
import base64
import json
import struct
from pathlib import Path
from solders.account import Account
from solders.instruction import AccountMeta, Instruction
from solders.keypair import Keypair
from solders.pubkey import Pubkey


def exercise(vm, pid, feeds, open_match, send):
    probe = json.loads(Path('../devnet/schedule-samples.json').read_text())
    clock_key = Pubkey.from_string('SysvarC1ock11111111111111111111111111111111')

    def clock(seconds, slot):
        value = vm.get_clock()
        value.unix_timestamp = seconds
        value.slot = slot
        vm.set_clock(value)

    for run in probe['runs']:
        first = run['samples'][0]['slot']
        for path in ('idealized', 'recorded', 'substitute'):
            clock(probe['start'], first)
            match = open_match(Keypair())
            keys = [AccountMeta(match,False,True)]
            keys.extend(AccountMeta(k,False,False) for k in [clock_key,*feeds])
            pulse = Instruction(pid,bytes([3,1]),keys)
            assert struct.unpack_from('<Q',vm.get_account(match).data,584)[0] == first
            for index in range(7):
                target = first+1500*index
                # Idealized timing is a positive control using recorded prices.
                # Recorded timing uses all three samples in arrival order.
                rows = run['samples'][3*index:3*index+3]
                if path == 'idealized':
                    rows = [dict(rows[0],slot=target)]
                if path == 'substitute' and index == 1:
                    rows = [rows[1]]
                for row in rows:
                    clock(row['received']//1000,row['slot'])
                    for key,raw in zip(feeds,row['accounts'],strict=True):
                        vm.set_account(key,Account(10_000_000,base64.b64decode(raw['data'][0]),
                                                  Pubkey.from_string(raw['owner']),False))
                    before = vm.get_account(match).data
                    send([pulse])
                    state = vm.get_account(match).data
                    if state[1] != before[1]:
                        assert row['slot'] == target and state[1] == index+1
                    if state[0] == 3:
                        assert state[2] == 0
                        send([pulse])
                        assert vm.get_account(match).data == state
                        break
                if state[0] == 3:
                    break
            if path == 'idealized':
                assert state[:2] == bytes([2,7])
            elif path == 'substitute':
                assert state[:3] == bytes([3,1,0])
            else:
                assert state[:2] == bytes([3,1])
            print(run['region'], path, 'settled' if state[0]==2 else 'void at checkpoint '+str(state[1]))
