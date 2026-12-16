# Conditional rule audit | 16 December 2026
Run python replay.py ARCHIVE_DIRECTORY first with the 30 original ZIPs listed in sources.txt to generate prices.npy. Run all commands in research/.
Read README.md for original data and sampling. Compare results.txt with python replay.py. The new sweep uses the same prices and order of events. On a little-endian Linux machine with Python, NumPy, SciPy, g++ and around 1 GB of free disk, run these commands from the extracted directory.

```
python -c 'import numpy as np;np.load("prices.npy").tofile("raw.bin")'
g++ -std=c++17 -O3 -fopenmp audit.cpp -o audit
OMP_NUM_THREADS=5 ./audit
python analyze.py
```

Compare output with audit.txt. Mode digits give seconds of fill delay and cost in basis points per unit of one-way turnover. The CSVs list each canonical rule and its daily points share against every other canonical rule. A win is 1, draw 0.5. Returns are rounded to one millionth of a basis point before comparison. No cash flows. Simulated research uses floating point. A deployed program would require explicit fixed-point arithmetic and rounding.

Rule code = 5 × condition + action. At each checkpoint the first matching rule acts, otherwise hold. Conditions 0–4 are positive current leader gaining faster than its own previous return, prior positive leader now negative, negative cross-asset mean, cross-asset return spread over 5 bp, and portfolio drawdown over 3 bp from its observed peak. First two require prior checkpoint data. Actions 0–4 are follow, fade, defend, reset to equal, hold. Follow and fade target equal weights shifted by 10 percentage points between extremes in opposite directions. Defend targets 10% cash and 18% per asset. Hold leaves positions untouched. Tied leaders use first asset in data order. These thresholds were chosen for this experiment.

All 25 cubed lists including repeats are evaluated as decision tables over all 32 Boolean inputs. Identical tables count once. Some distinct tables may still behave alike on reachable states. Ranking uses all other tables uniformly, excluding self. Top 50 selected by mean points share on Jan 1, Feb 1, Mar 1. Later comparison on Apr 1, May 1, Jun 1. Ties in selection use table order. These dates were already seen in the original experiment. This is exploratory validation. The toughest counter is retrospective. The top 50 return match statistic compares each of the selected rules with passive hold per later window and averages equal rounded returns. Equal returns do not establish equal actions.

Original win dependence check averages the nine momentum/contrarian win indicators in each window and pairs lags within dates. Bootstrap resamples six entire dates with replacement 50,000 times and reports the 2.5th and 97.5th percentiles. Only six sampled days. No population inference. No players, devnet, random baskets or real funds were tested.
