"""Capture all eight candidates on one persistent connection. Read-only."""
import json
import subprocess
import sys
import time
from pathlib import Path
import requests

root = Path(__file__).resolve().parents[1]
addresses = json.loads(subprocess.check_output([
    'node','-e','console.log(JSON.stringify(require("./program/draw.cjs").catalog.map(c=>c.address)))'
], cwd=root))
session = requests.Session()

def read(method, params):
    r = session.post('https://devnet-as.magicblock.app',
                     json=dict(id=1, jsonrpc='2.0', method=method, params=params), timeout=16)
    r.raise_for_status()
    return r.json()['result']

def capture():
    read('getSlot', [])
    start = int(time.time()) + 1
    snapshots = []
    for index in range(7):
        due = start + 15 * index
        while due-time.time() > 5:
            time.sleep(3)
            read('getSlot', [])
        time.sleep(max(0, due-time.time()))
        r = read('getMultipleAccounts', [addresses,dict(encoding='base64')])
        now = int(time.time())
        print(index, 'delay', now-due, 'slot', r['context']['slot'], flush=True)
        if not due <= now <= due+5:
            raise ValueError('missed checkpoint')
        accounts = [{k:v[k] for k in ('data','owner','executable')} for v in r['value']]
        snapshots.append(dict(now=now,slot=r['context']['slot'],accounts=accounts))
    return dict(region='as',start=start,snapshots=snapshots)

if __name__ == '__main__':
    record = capture()
    with open(sys.argv[1], 'x') as out:
        json.dump(record,out,indent=2)
        out.write('\n')
