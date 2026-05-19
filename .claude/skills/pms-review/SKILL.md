---
name: pms-review
description: Code review — check diff for quality, security, edge cases, score 1-10
---

# PMS Review Skill

## Activation
`/pms-review` — reviews staged changes or last commit diff

## Process

### 1. Get Diff
```bash
git diff --cached   # staged
# or
git diff HEAD~1     # last commit
```

### 2. Check Each Category

| Category | What to Check |
|---|---|
| Security | Injection, hardcoded secrets, auth bypass, exposed data |
| Error Handling | Every async has try/catch, errors surfaced not swallowed |
| Edge Cases | Null/undefined, empty arrays, boundary values, network failures |
| Readability | Clear names, no magic numbers, comments on complex logic |
| Standards | File size <200 lines, kebab-case names, no `any` escapes |

### 3. Score & Report
```
Security:       X/10
Error Handling: X/10
Edge Cases:     X/10
Readability:    X/10
Standards:      X/10
Overall:        X/10

Required: [blocking issues — must fix]
Optional: [suggestions — nice to have]
```

## Thresholds
- Overall < 6: block merge, escalate
- Overall 6–7: fix required items, re-review
- Overall 8+: approve
