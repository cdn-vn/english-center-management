# Development Standards

## Principles
YAGNI · KISS · DRY — in that order of priority.

## File Conventions
- **Naming**: kebab-case for JS/TS/Python/shell; PascalCase for C#/Java/Swift/Kotlin
- **Size**: max 200 lines per file — split into focused modules if exceeded
- **Structure**: one concern per file (route, service, component, util — not mixed)

## Code Quality
- No `any` in TypeScript without an explanatory comment
- No TODO/FIXME that blocks correctness — either fix it or create an issue
- No console.log in production code — use structured logger
- No hardcoded secrets, URLs, or magic numbers — use config/constants

## Error Handling
- Every async operation has explicit try/catch
- Errors must be logged with context before re-throwing
- Never swallow errors silently (`catch (e) {}` is banned)
- User-facing errors: sanitized message; internal: full stack in logs

## Security
- Validate all external inputs at system boundary (HTTP body, query params, env vars)
- Never trust client-supplied IDs for authorization — verify ownership server-side
- Secrets in env vars only — never committed to git

## Testing Requirements
- Happy path + at least 2 failure cases per function
- No mocks that hide real behavior — prefer integration tests over pure unit tests
- Tests must pass before merge — no exceptions

## Commit Format
`<type>(<scope>): <description> (#<issue>)`
Types: `feat` | `fix` | `refactor` | `test` | `docs` | `chore`
No AI references. No "enhanced", "improved", "optimized" without specifics.

## Harness Discipline (per ADR-0001)

- **Intake first**: see `feature-intake-policy.md` and `docs/FEATURE_INTAKE.md`
- **Done check**: see `done-definition.md` before claiming task complete
- **Harness changes**: see `harness-change-policy.md` — direct edits OK for evidence/status; rule + agent + hierarchy changes need human approval
- **Source of truth**: `docs/SOURCE_OF_TRUTH.md` lists reading order when sources conflict
