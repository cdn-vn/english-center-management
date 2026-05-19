---
name: pms-implement
description: Issue orchestration protocol — triage ready set, plan, implement in parallel, test, review, commit, close. Dependency-aware parallel execution using Task tool.
---

# pms-implement — Issue Orchestration Protocol

Invoked by pms-worker for each GitHub Issue batch. Follow phases in order.

> **Context:** You are operating INSIDE the product repository. Your CWD is the product repo.
> ALL commands (npm, yarn, git, curl, etc.) run relative to this directory.
> Never assume any globally running service (ports, servers) belongs to this product — always verify within the repo context.

> **UI/UX RULE:** For ANY issue touching UI, frontend, visual design, or user-facing components —
> invoke the `ui-ux-pro-max` skill (`.claude/skills/ui-ux-pro-max/`) BEFORE writing UI code.
> Use it for: color, layout, typography, components, responsive design, accessibility. **Non-negotiable.**

---

## Phase 0: LANE INTAKE (per ADR-0001 / docs/FEATURE_INTAKE.md)

Every issue carries a `lane:tiny|normal|high-risk` label set at creation time by classifyLane
(full hard-gate heuristic). Belt-and-suspenders: the orchestrator already gates on lane, but
re-check here so a misconfigured run-loop cannot bypass intake.

**For each issue you pick up:**

```bash
LANE=$(gh issue view <N> --repo <repo> --json labels --jq '.labels[].name | select(startswith("lane:"))')
```

- If `LANE` is empty → missing lane is a pipeline bug. Apply `needs-lane` and skip:
  ```bash
  gh label create needs-lane --repo <repo> --color 6a737d 2>/dev/null || true
  gh issue edit <N> --repo <repo> --add-label needs-lane
  gh issue comment <N> --repo <repo> --body "PMS: missing lane label — issue will not be auto-processed. Run \`pms lanes backfill <id>\` to classify, or set the lane manually."
  ```
  Return DONE_WITH_CONCERNS for this issue and move on. Do NOT classify inline.
- `lane:tiny` → skip Phase 2A (researcher/planner); self-review allowed for diff <100 lines.
- `lane:normal` → full pipeline (this skill).
- `lane:high-risk` → read `.pms/knowledge/.context.md` + `docs/decisions/` first. For dramatic
  changes (auth/RBAC/migration/payment/public API break): pause and ask the human, or create
  `plans/{date}-{slug}/high-risk/` (execplan/overview/design/validation) before any code.

---

## Phase 1: READY-SET TRIAGE

```bash
gh issue list --repo <repo> --state open --json number,title,body,labels,comments --limit 30
```

**Compute ready set:**
1. For each open issue, parse `**Blocked by:** #N, #M` from its body.
2. An issue is READY if all its blockers are CLOSED (or it has no `**Blocked by:**` footer).
3. Issues already labeled `ai` are in-flight — include them in the ready set (resume priority).

**Pick up to N issues** (N = parallelism limit from `.pms/product.yml`, default 2) from ready set by priority (P1 > P2 > P3, `ai`-labeled first).

**Conflict gate:** Only parallelize issues whose primary label scopes are disjoint:
- `docs` + `dev` → OK (parallel)
- `dev` + `dev` for features touching same domain → run serially

**Spawn decision per picked issue:**
- Issue has label `complex` OR body >50 lines OR touches ≥3 files/systems
  → Spawn `researcher` agent: "Research implementation approach for issue #N: [title]. Report ≤150 lines."
- Otherwise → plan inline (skip to Phase 2B)

---

## Phase 2A: PLAN (complex issues)

After researcher reports DONE:
- Spawn `planner` agent: "Create phased implementation plan for issue #N based on researcher report. Save to .pms/plans/issue-N/"

After planner reports DONE → proceed to Phase 3.

## Phase 2B: PLAN (simple issues)

Lead creates inline plan and posts as issue comment:
```bash
gh issue comment N --body "Plan: [1-3 sentence approach]"
```

---

## Phase 3: IMPLEMENT

Record pre-implementation commit: `PRE_SHA=$(git rev-parse HEAD)`

**Check for output file tasks:**
If the issue body contains `**Output:** \`{path}\``, this is a documentation/design task.
- The deliverable is a file to be written at `{path}` (relative to repo root)
- Create the parent directory if needed: `mkdir -p $(dirname {path})`
- Instruct fullstack-developer to write the file content at `{path}` as the primary deliverable
- Example prompt addition: "Write your output to `{path}`. This is a docs/design task — the deliverable is the file itself."

**If multiple non-conflicting issues picked in Phase 1:**

Spawn `fullstack-developer` sub-agents IN PARALLEL using a single message with multiple Task tool calls:

```
Task(subagent_type="fullstack-developer", prompt="
  Issue #N — [title]
  Read the full issue: gh issue view N --repo <repo>
  1. Add 'ai' label: gh issue edit N --repo <repo> --add-label ai
  2. Implement all required changes (modify only files relevant to this issue)
  [If outputPath: 3. Write deliverable to {path}]
  3. Stage with: git add <specific files you modified> (NOT git add -A)
  4. DO NOT commit. DO NOT close the issue.
  Return: list of staged files + 1-line implementation summary.
  Status: DONE | BLOCKED | NEEDS_CONTEXT
")
```

Wait for ALL sub-agents to return before proceeding to Phase 4.

**If only 1 issue picked:**

Spawn single `fullstack-developer`:
- Provide: issue title, plan (inline or path to .pms/plans/issue-N/), files to modify
- If outputPath detected: add "Save output to `{path}`" to the prompt
- Sub-agent stages but does NOT commit
- Wait for status:
  - DONE → Phase 4
  - DONE_WITH_CONCERNS → fix if correctness issue, else Phase 4
  - BLOCKED → provide context, re-dispatch (max 2 retries); if still BLOCKED → Phase 7 (mark blocked)
  - NEEDS_CONTEXT → provide missing info, re-dispatch

---

## Phase 4: TEST-FIX LOOP (iterative, max N cycles)

Read `testing.max_iterations` from `.pms/product.yml` (default: 2, clamped to [1, 5]).

**Iterative loop:**
```
for CYCLE in 1..max_iterations:
  spawn `tester`:
    "Run test suite for changes in issue #N. Report ALL failures with file:line and error message. Do NOT skip, mock, or disable tests."
  if DONE or DONE_WITH_CONCERNS → break to Phase 4-Guard
  if BLOCKED or failures:
    Extract failure list (test names + error messages)
    spawn `fullstack-developer`:
      "Fix these test failures from your implementation of #N:\n[failure list]\nFix actual code, do NOT skip/mock tests. Stage changes, do not commit."
    continue to next cycle
after max_iterations with failures:
  → mark issue `blocked`, skip to Phase 7
```

**Key change from previous:** Replaces debug→retest pattern with build-test-fix iteration. Agent fixes own mistakes based on concrete test failure feedback instead of generic "debug" instruction.

### Phase 4-Guard: TEST-CHEAT DETECTION

After the fix loop passes, detect whether agent weakened tests to pass:

```bash
git diff $PRE_SHA HEAD -- '**/*.test.*' '**/*.spec.*' 'tests/**' '__tests__/**' \
  | grep -E '^\+.*\.(skip|only|todo|xit|xdescribe)\(|^-.*\b(it|test|expect)\(' || true
```

If matches found (tests were skipped, deleted, or weakened):
1. Revert test files: `git checkout $PRE_SHA -- <test files>`
2. Re-run Phase 4 loop with warning: "Do NOT modify test files"
3. If still fails → mark blocked

---

## Phase 4-E2E: E2E SMOKE TEST (conditional)

Skip if `testing.e2e` not configured in `.pms/product.yml`.

**Precondition:** `dev_server` must be configured in product.yml. If not, skip with warning.

> Note: After "Development Server Setup" completes, the next sibling task "Public Dev URL via Tailscale Funnel" exposes the server publicly via `tailscale funnel --bg <port>`. See `.claude/agents/devops.md` (section "Tailscale Funnel") for the full sequence.

If configured:
1. Ensure dev server is running (start per DEV SERVER RULE if not). Verify via `.pms/dev-server.log`.
2. Spawn `tester`:
   - "Run E2E smoke tests using {framework} (config: {config_file}, base URL: {base_url}). Verify new pages load, critical user flows work, no console errors. Report pass/fail per test."
3. If BLOCKED (E2E failures):
   - First check: is dev server actually running? If not, fix server before blaming UI.
   - Spawn `fullstack-developer`: "Fix E2E failures for #N: [failure list]. Fix routing/navigation/UI handlers."
   - Re-run E2E tester (max 1 round)
   - Still BLOCKED → mark blocked, skip

---

## Phase 5: REVIEW

Compare diff since pre-implementation: `git diff $PRE_SHA HEAD`

**Spawn `code-reviewer` if ANY of:**
- `git diff $PRE_SHA HEAD` line count >100
- Issue has label `needs-review`
- Changes touch: auth, payments, data models, security-related files

**Self-review (lead) if none of the above:**
- Read `git diff $PRE_SHA HEAD`
- Check: security, edge cases, YAGNI/KISS/DRY

After review:
- Score ≥8, 0 criticals → Phase 6
- Score <8 OR criticals → re-spawn fullstack-developer to fix, then re-review (max 2 cycles)

---

## Phase 6: COMMIT + CLOSE

Lead commits sequentially for each sub-agent result in the batch.

**For each issue in the batch:**

```bash
# Check for file conflicts with previously committed issues in this batch
git diff --cached --name-only

# If conflict detected with a prior commit in this batch: log warning, commit anyway
# [conflict] file X touched by both #N and #M, kept #M version

git status                          # verify only expected files changed
git add <verified-changed-files>    # stage only expected files (already staged by sub-agent)
# For docs/design tasks: also stage the outputPath file if present
git commit -m "feat/fix: [issue title] (#N)"
gh issue comment N --body "Done: [2-3 sentence summary]"
gh issue close N
```

For docs/design tasks: verify the `outputPath` file exists before committing. If missing, re-dispatch fullstack-developer to create it.

**Feedback auto-close (per ADR-0002):** if the issue belongs to a plan version with `parent_feedback_issue` set in `.pms/plans/plan-vN.json`, after closing N check whether all sibling tasks of that plan are also closed. If so, close the parent feedback issue with a summary comment. The CLI helper `closeFeedbackIfPlanComplete(productId)` in `src/lib/plan-generator.ts` does this idempotently — agents may invoke it via a tiny Node one-liner from the orchestrator after each issue close.

**After ALL issues in the batch are closed, run integration validation:**

### Phase 6B: INTEGRATION VALIDATION

If any issue in this batch created new pages, routes, or screens (hint: check git diff for new files in pages/, routes/, app/ directories):
1. Spawn code-reviewer: "Integration audit — verify all new routes/pages from this batch are linked in navigation and reachable from the app entry point. Check for dead-end pages with no inbound navigation links. Report each new page and whether it is reachable. Do NOT make code changes — report only."
2. If dead-end pages found → spawn fullstack-developer to fix navigation/routing, then re-audit (max 2 cycles)
3. If still broken after 2 cycles → label remaining issues as `blocked`, log warning, advance phase anyway
4. Only advance phase after integration validation passes or max cycles exhausted

Skip this step if the batch contained only docs, config, or backend-only changes.

**After integration validation passes, run phase auto-advance once:**
```bash
node -e "
const fs=require('fs'),yaml=require('js-yaml'),{execSync}=require('child_process');
try {
  const c=yaml.load(fs.readFileSync('.pms/product.yml','utf8'));
  const ph=c.phases||[];
  const ci=ph.findIndex(p=>p.name===c.status);
  if(ci<0||ci>=ph.length-1) process.exit(0);
  const types=[...new Set(ph[ci].tasks.filter(t=>t.enabled!==false).map(t=>t.type))];
  let open=0;
  for(const t of types){
    try{ open+=JSON.parse(execSync('gh issue list --label '+t+' --state open --json number',{encoding:'utf8'})).length; }catch{}
  }
  if(open===0){
    const nx=ph[ci+1].name;
    c.status=nx;
    fs.writeFileSync('.pms/product.yml',yaml.dump(c,{lineWidth:-1}),'utf8');
    execSync('git add .pms/product.yml');
    execSync(\"git commit -m 'chore: advance phase to \"+nx+\"'\");
    console.log('Phase advanced to: '+nx);
  }
} catch(e){ console.error(e.message); }
" 2>/dev/null || true
```

---

## Phase 7: NEXT

```bash
gh issue list --assignee @me --state open --json number,title,labels
```
- Issues remaining → sort by priority, repeat from Phase 1 (recompute ready set)
- No issues → write session summary to `.pms/logs/session-[date].md`, stop

---

## Blocked Issue Protocol

```bash
gh issue comment N --body "Blocked: [reason]. Needs: [what is required]"
gh issue edit N --add-label "blocked"
```
Skip to Phase 7.

---

## Status Protocol

Every spawned agent MUST end with:
```
**Status:** DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
**Summary:** [1-2 sentences]
**Details:** [if not DONE]
```

| Status | Lead Action |
|--------|-------------|
| DONE | Proceed to next phase |
| DONE_WITH_CONCERNS | Fix if correctness/security, proceed if observational |
| BLOCKED | Provide context → re-dispatch; after 3 attempts → mark blocked |
| NEEDS_CONTEXT | Provide missing info → re-dispatch |
