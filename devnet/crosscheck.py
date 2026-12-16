"""Recompute both portfolios with Python integer arithmetic and compare to Node."""
import json
from pathlib import Path
import subprocess
import sys


def compute(prices, rules):
    high_water = 10**12
    assets = [high_water // 5] * 5
    cash = 0
    prev = None
    steps = []
    for tick, (before, after) in enumerate(zip(prices, prices[1:]), 1):
        returns = []
        for j, (x, y) in enumerate(zip(before, after)):
            assets[j] = assets[j] * y // x
            returns.append((1 if y >= x else -1) * (abs(y-x) * 10**9 // x))
        balance = cash + sum(assets)
        high_water = max(high_water, balance)
        if tick == 6:
            return dict(final=str(balance), steps=steps)
        leader = returns.index(max(returns))
        trailer = returns.index(min(returns))
        flags = [prev is not None and returns[leader] > max(0, prev[leader]),
                 prev is not None and max(prev) > 0 and returns[prev.index(max(prev))] < 0,
                 sum(returns) < 0, max(returns)-min(returns) > 500000,
                 (high_water-balance)*10000 > high_water*3]
        rule = next((r for r in rules if flags[r//5]), None)
        action = rule % 5 if rule is not None else 4
        if action != 4:
            targets = [18 if action == 2 else 20] * 5
            if leader != trailer and action in (0, 1):
                targets[leader], targets[trailer] = [(30, 10), (10, 30)][action]
            assets = [balance * weight // 100 for weight in targets]
            cash = balance - sum(assets)
        steps.append(dict(checkpoint=tick, action=action, rule=rule, value=str(balance)))
        prev = returns
    raise ValueError('incomplete')


if __name__ == "__main__":
    for filename in sys.argv[1:]:
        record = json.loads(Path(filename).read_text())
        output = json.loads(subprocess.check_output(['node', str(Path(__file__).with_name('verify.cjs')), filename]))
        prices = [[int(q['p']) for q in s['quotes']] for s in record['snapshots']]
        for side, field in enumerate(['defender', 'challenger']):
            rules = json.loads(record[field]['message'])['rules']
            if compute(prices, rules) != output['sides'][side]:
                raise ValueError('replay mismatch for '+field)
        print(filename, 'both portfolios match', output['winner'], output['digest'])
