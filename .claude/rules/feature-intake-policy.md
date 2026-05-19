# Feature Intake Policy

Every implementation request enters the intake gate before code changes — whether it arrives as a GitHub Issue, Telegram command, or direct chat. The full process lives in `docs/FEATURE_INTAKE.md`. This rule fixes when and how it must run.

## When Intake Runs

Intake runs for every task EXCEPT:

- Pure clarifying questions ("how does X work?").
- Resuming a previously-classified story (lane already chosen).
- Continuing the same plan within an active session.

Otherwise, the `planner` agent (or the orchestrator if no planner is spawned) runs intake first.

## Required Output

Every intake produces these 5 fields:

```
Lane: tiny | normal | high-risk
Reason: <which flags or hard gates triggered the lane>
Docs: <product docs touched>
Story: <plan/story path, or "n/a" for tiny>
Validation: <which test layers will be run>
```

If output is missing any field, the orchestrator MUST re-run intake.

## Lane Routing

| Lane | What happens next |
|------|-------------------|
| tiny | Patch directly. No plan dir. Run available quick checks. |
| normal | Create `plans/{date}-{slug}/` + `story-packet-template.md`. Update `docs/TEST_MATRIX.md` after tests. |
| high-risk | Create `plans/{date}-{slug}/high-risk/` (4 files). ASK human confirmation if direction is ambiguous. Add ADR if architecture/contract changes. |

## Hard Gates

Force high-risk unless human explicitly narrows scope:

- Auth, Authorization, Data loss/migration, Audit/security, External provider behavior change, Removing or weakening validation requirements.

## Cross-references

- Full flow + risk flags: `docs/FEATURE_INTAKE.md`
- Done definition: `done-definition.md`
- Harness change rules: `harness-change-policy.md`
