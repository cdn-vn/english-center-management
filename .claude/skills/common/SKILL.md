---
name: common
description: Shared conventions — commits, issue refs, error handling patterns
---

# Common Conventions

## Commit Messages
Format: `<type>(<scope>): <description> (#<issue>)`

Types: `feat` | `fix` | `refactor` | `test` | `docs` | `chore`

Examples:
- `feat(auth): add JWT refresh token (#42)`
- `fix(api): handle null user on profile fetch (#67)`
- `refactor(db): extract query builder to separate module`

## Issue References
- Always close issues via commit or PR: `Closes #<n>` in PR body
- Reference issues in branch names: `feat/42-add-jwt-refresh`

## Error Handling Patterns
```ts
// Always explicit — no silent failures
try {
  const result = await operation()
  return result
} catch (error) {
  logger.error('operation failed', { error, context })
  throw new AppError('operation failed', { cause: error })
}
```

## File Naming
- JS/TS: `kebab-case-descriptive-name.ts`
- Components: `kebab-case-component-name.tsx`
- Tests: `kebab-case-component-name.test.ts`
- Max 200 lines per file — split if exceeded
