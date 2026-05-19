---
name: pms-optimize
description: Autonomous optimization loop — iterate against a metric, keep improvements
---

# PMS Optimize Skill

## Activation
`/pms-optimize --metric <metric> --iterations <N>`

Metrics: `coverage` | `performance` | `bundle-size` | `lint-score`

## Loop

```
baseline = measure(metric)
for i in 1..N:
  apply_optimization(current_findings)
  result = measure(metric)
  if result > baseline:
    keep(); baseline = result
  else:
    revert()  # git checkout -- .
  log(i, baseline, result)
report(final_baseline, improvements_kept, regressions_discarded)
```

## Measure Commands by Metric
- `coverage`: `npm test -- --coverage` → parse coverage %
- `performance`: `npm run bench` or `lighthouse` score
- `bundle-size`: `npm run build` → parse dist size
- `lint-score`: `eslint . --format json` → error count (lower = better)

## Guards
- Never optimize test files to inflate coverage scores
- Revert means `git checkout -- <changed-files>` — no stash tricks
- Stop early if 3 consecutive iterations produce no improvement
- Report: iterations run, metric delta, files changed
