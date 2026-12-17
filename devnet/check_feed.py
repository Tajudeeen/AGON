"""Read-only SOL/USD preflight. HTTP round-trip age includes network latency.
Layout reference https://docs.magicblock.gg/pages/tools/oracle/implementation
"""
import base64
import concurrent.futures
import json
import struct
import subprocess
import time

ADDRESS = "ENYwebBThHzmzwPLAQvCucUTsjyfBSZdD9ViXksS4jPu"
OWNER = "PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd"
ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'


def parse(value, now, max_age=5):
    if not value or value['owner'] != OWNER or value.get('executable'):
        raise ValueError('Missing account or wrong owner')
    data, encoding = value['data']
    if encoding != 'base64':
        raise ValueError('Unexpected encoding')
    raw = base64.b64decode(data, validate=True)
    if len(raw) not in (134,144) or raw[:8].hex() != "eaa10e24acef0fe8" or int.from_bytes(raw[89:93],"little") != 8 or raw[40] != 1:
        raise ValueError('Unexpected layout or verification level')
    key = 0
    for char in ADDRESS:
        key = key * 58 + ALPHABET.index(char)
    if raw[41:73] != key.to_bytes(32, 'big'):
        raise ValueError('Unexpected feed ID')
    price, conf, _, stamp = struct.unpack_from('<qQiq', raw, 73)
    if price <= 0 or conf * 100 > price:
        raise ValueError('Invalid price or wide confidence interval')
    if not 0 <= now - stamp <= max_age:
        raise ValueError(f'Feed outside sample age limit ({now-stamp:.2f}s)')
    # SOL/USD uses the feed list scale. The wire exponent is not authoritative.
    return stamp, price / 100_000_000


def check(region):
    req = json.dumps(dict(jsonrpc="2.0", id=1, method='getAccountInfo',
                          params=[ADDRESS, {'encoding':'base64'}]))
    last = None
    for _ in range(2):
        result = json.loads(subprocess.check_output([
            'curl','-fsS','--max-time','20',f'https://devnet-{region}.magicblock.app',
            '-H','Content-Type: application/json','-d',req]))['result']
        now = time.time()
        stamp, price = parse(result['value'], now)
        if last is not None and stamp <= last:
            raise ValueError('Feed did not advance')
        print(region, 'slot', result['context']['slot'], 'timestamp',stamp,
              'SOL/USD',price, 'age',round(now-stamp,2))
        if last is None:
            time.sleep(2)
        last = stamp


if __name__ == '__main__':
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        list(pool.map(check, ['eu','as']))
