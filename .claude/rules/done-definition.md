# Done Definition

A task is done only when ALL of these are true:

1. **Behavior**: the requested change is implemented OR the blocker is documented (in `docs/HARNESS_BACKLOG.md` for structural blockers, in the plan/story file for tactical blockers).
2. **Docs current**: any product docs the change touched are updated. Cross-links remain valid.
3. **Story/plan current**: the story packet's status moved (planned → in_progress → implemented). The Validation table is filled.
4. **TEST_MATRIX current**: `docs/TEST_MATRIX.md` row exists for the story; status is `implemented` only if proof exists for the lane's required columns.
5. **Validation run**: build / lint / typecheck / tests were actually run when commands exist. Results included in the validation report or PR description. Don't claim a check passed if you didn't run it.
6. **Harness delta noted**: if friction was found, either fixed in-flight (rule edit, template adjustment) OR appended to `docs/HARNESS_BACKLOG.md` as `proposed`.
7. **Final response**: clearly states what changed AND what was not attempted (or punted to follow-up).

## Lane Adjustments

| Lane | Required columns of TEST_MATRIX |
|------|---------------------------------|
| tiny | Optional (only if code touched). Quick check is enough. |
| normal | Unit + Integration at minimum. E2E if user-facing. |
| high-risk | Unit + Integration + E2E + Platform/Release as the validation table requires. |

## Code-reviewer Checklist

Before approving:

- [ ] Lane recorded in story/plan
- [ ] AC items each have linked test or evidence
- [ ] TEST_MATRIX row updated
- [ ] Validation commands actually executed
- [ ] Final response says what was NOT done
- [ ] Harness delta noted (in plan or HARNESS_BACKLOG)
- [ ] No silent rule changes (see `harness-change-policy.md`)

## Cross-references

- Intake: `feature-intake-policy.md` → `docs/FEATURE_INTAKE.md`
- Test pyramid: `docs/testing-strategy.md`
- Harness change rules: `harness-change-policy.md`
