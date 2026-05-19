# Harness Change Policy

The "harness" is the set of files that govern HOW agents and humans collaborate (rules, agent prompts, templates, intake, source-of-truth hierarchy). Changing the harness changes everyone's future workflow.

## Direct Edits Allowed

Agents may update directly without human confirmation:

- Story status and evidence sections in story packets.
- `docs/TEST_MATRIX.md` rows (add story, change status from in_progress → implemented, attach evidence).
- Links between story packets and product docs.
- Validation notes and validation reports.
- Small clarifications tied to the current task (typo, broken link, missing word).
- Append to `docs/HARNESS_BACKLOG.md` with status `proposed`.
- New entry in `docs/decisions/` with status `Proposed`.

## Needs Human Confirmation

Agents must STOP and ask before:

- Changing architecture direction in `docs/system-architecture.md` (layering rules, dependency table, parse-first boundary, observability contract).
- Removing or weakening validation requirements (TEST_MATRIX columns, lane requirements).
- Changing the source-of-truth hierarchy in `docs/SOURCE_OF_TRUTH.md`.
- Changing risk classification rules (`docs/FEATURE_INTAKE.md` flag list, hard gates, lane routing).
- Replacing or restructuring the workflow rules (`workflow.md`).
- Moving a backlog item from `proposed` to `accepted` / `implemented` / `rejected`.
- Marking an ADR as `Accepted` (drafts are fine; acceptance is human).
- Creating or modifying agent prompts in `.claude/agents/` (substantive logic changes — not whitespace/typo fixes).

## How To Ask

When stopping for confirmation, state:

1. What you would change (1–2 sentences).
2. Why (which friction observed, which task triggered it).
3. The smaller alternative if rejected (e.g. "or I can just add a note to HARNESS_BACKLOG instead").

## Why This Rule Exists

The harness grows from friction. But uncontrolled growth = chaos: rules contradict each other, source of truth drifts, agents disagree. The split:

- Append fast (proposals, evidence, status moves).
- Restructure slow (rules, hierarchy, classification).
