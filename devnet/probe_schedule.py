"""Read-only availability experiment. One session per region, no transactions."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import sys
import time
import requests

FEEDS = json.loads((Path(__file__).resolve().parents[1]/'program/feeds.json').read_text())
OFFSETS = (150, 650, 1250)


def record(region, start):
    samples = []
    with requests.Session() as session:
        def rpc(method, params):
            response = session.post(f'https://devnet-{region}.magicblock.app',
                json=dict(id=1, jsonrpc='2.0', method=method, params=params), timeout=6)
            response.raise_for_status()
            return response.json()['result']

        for index in range(7):
            due = start + 15*index
            while due-time.time() > 4:
                try:
                    rpc('getSlot', [])
                except (requests.RequestException, KeyError):
                    pass
                time.sleep(2)
            for offset in OFFSETS:
                time.sleep(max(0, due+offset/1000-time.time()))
                row = dict(index=index,offset=offset,sent=int(time.time()*1000))
                if row['sent'] >= (due+6)*1000:
                    row['error'] = 'skipped after deadline'
                else:
                    try:
                        result = rpc('getMultipleAccounts',[FEEDS,dict(encoding='base64')])
                        row['slot'] = result['context']['slot']
                        row['accounts'] = [{k:a[k] for k in ('owner','executable','data')}
                                           for a in result['value']]
                    except (requests.RequestException, KeyError, TypeError, ValueError) as exc:
                        row['error'] = type(exc).__name__
                row['received'] = int(time.time()*1000)
                samples.append(row)
            print(region,index, [s.get('slot',s.get('error')) for s in samples[-3:]],flush=True)
    return dict(region=region,samples=samples)


if __name__ == '__main__':
    with open(sys.argv[1], 'x') as output, ThreadPoolExecutor(2) as pool:
        start = int(time.time())+12
        runs = list(pool.map(lambda region:record(region,start), ('as','eu')))
        json.dump(dict(start=start,feeds=FEEDS,runs=runs),output,separators=(',',':'))
        output.write('\n')
