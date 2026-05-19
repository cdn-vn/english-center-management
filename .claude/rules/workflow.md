# Workflow Rules

## Step 0: Feature Intake (REQUIRED FIRST)

Before any code work, run intake gate per `docs/FEATURE_INTAKE.md` and `.claude/rules/feature-intake-policy.md`:

1. Classify input type and count risk flags.
2. Choose lane: tiny (0–1 flags) | normal (2–3) | high-risk (4+ OR hard gate).
3. Lane routing:
   - **tiny** → patch directly, no plan dir; run quick checks
   - **normal** → create `plans/{date}-{slug}/` + `story-packet-template.md`; update `docs/TEST_MATRIX.md`
   - **high-risk** → create `plans/{date}-{slug}/high-risk/` (4-file folder); ASK human if ambiguous; add ADR if architecture/contract changes
4. Hard gates (force high-risk): Auth, Authorization, Data loss/migration, Audit/security, External provider behavior, Validation weakening.
5. Output the 5 fields: `Lane / Reason / Docs / Story / Validation` BEFORE proceeding.

Skip Step 0 only when: pure clarifying question, resuming a previously-classified story, or continuing same plan within active session.

## Agent Delegation

### When to Spawn Subagents
- Any task requiring 3+ distinct steps → delegate to specialized agent
- Research before implementation → always spawn `researcher` first
- Implementation complete → always spawn `test-runner` before review
- Tests pass → spawn `code-reviewer` before committing
- Reviewer confirms `done-definition.md` checklist before approval

### Sequential vs Parallel

**Sequential** (output of one feeds next):
```
researcher → planner → fullstack-developer → tester → code-reviewer
```

**Parallel** (independent, no file overlap):
```
researcher-A (backend patterns) + researcher-B (frontend patterns) → planner
fullstack-developer (API) + fullstack-developer (UI) → tester
```

### Blocked Task Handling
1. First: provide missing context and retry once
2. Second failure: break task into smaller steps
3. Third failure: escalate to user — never retry blindly

## Subagent Prompt Requirements
Every subagent prompt must include:
- Specific task description (not "continue from before")
- Files to read + files to modify (explicit paths)
- Acceptance criteria
- Work context path + reports path

## Status Protocol
Subagents end responses with:
```
**Status:** DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
**Summary:** [1-2 sentences]
**Concerns/Blockers:** [if applicable]
```

Controller actions:
- DONE → proceed to next step
- DONE_WITH_CONCERNS → assess concern, proceed if observational
- BLOCKED / NEEDS_CONTEXT → must change something before retry
