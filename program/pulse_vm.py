"""Repeat the exact same instruction against real SBF code and a local clock."""
import base64
import json
import struct
import subprocess
from pathlib import Path
from solders.account import Account
from solders.instruction import AccountMeta, Instruction
from solders.keypair import Keypair
from solders.pubkey import Pubkey


def exercise(vm, pid, strategy, feeds, open_match, send, now):
    original = vm.get_account(strategy).data

    def create(start):
        now(start)
        player = Keypair()
        match = open_match(player)
        opening = dict(program=str(pid), match=str(match), strategy=str(strategy),
                       challenger=str(player.pubkey()), start=start,
                       rules=[[7, 12, 1], [21, 8, 1]])
        out = json.loads(subprocess.check_output(
            ['node', 'pulse.cjs', str(pid), str(match)]))
        keys = [AccountMeta(Pubkey.from_string(k), sign, write) for k, sign, write in out['keys']]
        ix = Instruction(Pubkey.from_string(out['program']), bytes.fromhex(out['data']), keys)
        assert keys[0].pubkey == match and not any(k.is_signer for k in keys)
        return match, opening, ix, out['iterations']

    def load(row, shift=0):
        for i, (key, entry) in enumerate(zip(feeds, row['accounts'][:5], strict=True)):
            data = bytearray(base64.b64decode(entry['data'][0], validate=True))
            if shift and i == 4:
                stamp = struct.unpack_from('<q', data, 93)[0]
                struct.pack_into('<q', data, 93, stamp + shift)
            vm.set_account(key, Account(10_000_000, bytes(data),
                           Pubkey.from_string(entry['owner']), entry['executable']))

    for path in ('raw.json', '../devnet/basket.json'):
        record = json.loads(Path(path).read_text())
        start = record['start']
        match, opening, ix, _ = create(start)
        # Repeated submissions use new blockhashes but identical instruction bytes.
        for i, row in enumerate(record['snapshots']):
            due = start + i*15
            load(row)
            if i:
                before = vm.get_account(match).data
                now(due-1)
                send([ix])
                assert vm.get_account(match).data == before
            now(row['now'])
            send([ix])
            state = vm.get_account(match).data
            assert state[1] == i+1
            send([ix])
            assert vm.get_account(match).data == state
        assert state[0] == 2
        now(start+120)
        send([ix])
        assert vm.get_account(match).data == state
        assert vm.get_account(strategy).data == original
        if path == 'raw.json':
            info = dict(address=str(match), owner=str(pid), executable=False, data=state.hex())
            report = json.loads(subprocess.check_output(['node','settlement.cjs',path,'pulse'],
                input=json.dumps(dict(opening=opening,info=info)).encode()))
            assert report['matchedBytes'] == 584
            print('Independent replay matched all 584 bytes')
        print(path, 'seven checkpoints, duplicate and early calls left state unchanged')

    record = json.loads(Path('raw.json').read_text())
    start = record['start']
    row = record['snapshots'][0]
    match, _, ix, iterations = create(start)
    initial = vm.get_account(match).data
    # An indexed instruction must never provide an alternate scoring path.
    send([Instruction(pid, bytes([2,0]), ix.accounts)], error=13)
    for shift, expected in [(-6,19),(-1,22),(1,22)]:
        now(start+1)
        load(row, shift)
        send([ix], error=expected)
        assert vm.get_account(match).data == initial
    load(row)
    now(start+5)
    send([ix])
    assert vm.get_account(match).data[:2] == bytes([1,1])
    now(start+21)
    send([ix])
    terminal = vm.get_account(match).data
    assert terminal[:3] == bytes([3,1,0])
    now(start+30)
    send([ix])
    assert terminal == vm.get_account(match).data
    print('Wrong-second quotes and legacy path rejected, +5s accepted, +6s void persisted')

    # A finite simulated one-second cadence, including a dropped delivery.
    # The fixture holds each captured price until the next recorded checkpoint.
    # This tests scheduling logic, not intra-second quote availability.
    for outage in (False, True):
        match, _, ix, iterations = create(start)
        assert iterations == 96
        transitions = []
        for elapsed in range(1, iterations+1):
            now(start+elapsed)
            if elapsed == 30 or (outage and 45 <= elapsed <= 50):
                continue
            load(record['snapshots'][min(elapsed//15,6)])
            before = vm.get_account(match).data
            send([ix])
            after = vm.get_account(match).data
            if before != after:
                transitions.append(elapsed)
        if outage:
            assert transitions == [1,15,31,51] and after[:3] == bytes([3,3,0])
        else:
            assert transitions == [1,15,31,45,60,75,90] and after[0] == 2
        assert vm.get_account(strategy).data == original
        print('96 scheduled opportunities, changes at', transitions,
              'void' if outage else 'settled')

    # A retry must not substitute a new price after the due quote was overwritten.
    match, _, ix, _ = create(start)
    for index in (0, 1):
        now(start + index*15)
        load(record['snapshots'][index])
        send([ix])
    before = vm.get_account(match).data
    for delay in range(1, 6):
        now(start + 30 + delay)
        load(record['snapshots'][2], shift=delay)
        send([ix], error=22)
        assert vm.get_account(match).data == before
    now(start + 36)
    send([ix])
    assert vm.get_account(match).data[:3] == bytes([3,2,0])
    print('One overwritten quote: five rejected retries, void at 36 seconds')

    # Same second, different observed slots. Both paths must be scored from
    # the actual account bytes, without carrying a quote into a later slot.
    path = '../devnet/schedule-samples.json'
    probe = json.loads(Path(path).read_text())
    reports = json.loads(subprocess.check_output(['node', '../devnet/availability.cjs', path]))
    for run, report in zip(probe['runs'], reports, strict=True):
        winners = []
        for j, offset in enumerate((150, 650)):
            match, _, ix, _ = create(probe['start'])
            expected = report['outcomes'][j]
            assert expected, 'incomplete recorded path'
            for i, sample in enumerate(run['samples'][j::3]):
                assert sample['index']==i and sample['offset']==offset
                now(sample['received']//1000)
                load(sample)
                send([ix])
            state=vm.get_account(match).data
            assert state[:2]==bytes([2,7])
            assert struct.unpack_from('<Q',state,80)[0]==int(expected['defender'])
            assert struct.unpack_from('<Q',state,152)[0]==int(expected['challenger'])
            winner=['draw','defender','challenger'][state[2]]
            assert winner==expected['winner']
            winners.append(winner)
        assert winners[0]!=winners[1]
        print(run['region'], 'same-second reversal reproduced in SBF', winners)
