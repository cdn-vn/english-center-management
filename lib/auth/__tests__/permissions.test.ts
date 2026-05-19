/**
 * Unit tests for the permission helpers and session-claim reader.
 *
 * Runs under Node's built-in test runner (`node --test`). Node 22+ supports
 * `--experimental-strip-types` so we can import the production `.ts`
 * modules directly without adding a new test-runner dependency.
 *
 * Issue: #16
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import type { User } from '@supabase/supabase-js';

import {
  ROLE_HOME,
  ROLE_PREFIX,
  isAllowed,
  isPublicPath,
  roleHome,
} from '../permissions.ts';
import { getSessionRole } from '../session.ts';
import type { UserRole } from '../../types/database.ts';

// ---------------------------------------------------------------------------
// roleHome / ROLE_HOME — every role maps to a route under its own prefix.
// ---------------------------------------------------------------------------
test('roleHome returns each of the 7 mappings', () => {
  const expected: Record<UserRole, string> = {
    chain_owner: '/chain-owner/dashboard',
    branch_manager: '/branch-manager/dashboard',
    sales_consultant: '/sales-consultant/dashboard',
    teacher: '/teacher/dashboard',
    accountant: '/accountant/dashboard',
    parent: '/parent/dashboard',
    student: '/student/dashboard',
  };
  for (const role of Object.keys(expected) as UserRole[]) {
    assert.equal(roleHome(role), expected[role]);
    assert.equal(ROLE_HOME[role], expected[role]);
    // Home must always live under the role's prefix.
    assert.ok(ROLE_HOME[role].startsWith(`${ROLE_PREFIX[role]}/`));
  }
});

// ---------------------------------------------------------------------------
// isAllowed — same-prefix paths.
// ---------------------------------------------------------------------------
test('isAllowed returns true for paths under the role prefix', () => {
  const cases: ReadonlyArray<readonly [UserRole, string]> = [
    ['teacher', '/teacher/dashboard'],
    ['teacher', '/teacher/classes/abc'],
    ['teacher', '/teacher'],
    ['chain_owner', '/chain-owner/reports/q1'],
    ['branch_manager', '/branch-manager/dashboard'],
    ['accountant', '/accountant/exports'],
  ];
  for (const [role, path] of cases) {
    assert.equal(isAllowed(role, path), true, `${role} should access ${path}`);
  }
});

// ---------------------------------------------------------------------------
// isAllowed — cross-role denials.
// ---------------------------------------------------------------------------
test('isAllowed returns false for paths under another role prefix', () => {
  const cases: ReadonlyArray<readonly [UserRole, string]> = [
    ['teacher', '/chain-owner/dashboard'],
    ['parent', '/teacher/classes/abc'],
    ['student', '/accountant/exports'],
    ['sales_consultant', '/branch-manager/dashboard'],
    ['accountant', '/chain-owner/reports/q1'],
  ];
  for (const [role, path] of cases) {
    assert.equal(
      isAllowed(role, path),
      false,
      `${role} must NOT access ${path}`
    );
  }
});

// ---------------------------------------------------------------------------
// isAllowed — shared authenticated paths (every role).
// ---------------------------------------------------------------------------
test('isAllowed returns true for shared authenticated paths regardless of role', () => {
  const roles: UserRole[] = [
    'chain_owner',
    'branch_manager',
    'sales_consultant',
    'teacher',
    'accountant',
    'parent',
    'student',
  ];
  for (const role of roles) {
    assert.equal(isAllowed(role, '/dashboard'), true);
    assert.equal(isAllowed(role, '/403'), true);
  }
});

// ---------------------------------------------------------------------------
// isAllowed must NOT collapse partial-prefix matches.
// `/chain-owner-foo` is NOT under `/chain-owner` — guard against
// `startsWith` without a path separator.
// ---------------------------------------------------------------------------
test('isAllowed rejects partial-prefix collisions', () => {
  assert.equal(isAllowed('chain_owner', '/chain-owner-foo'), false);
  assert.equal(isAllowed('teacher', '/teacher-supervisor'), false);
});

// ---------------------------------------------------------------------------
// isPublicPath — login + static assets bypass auth.
// ---------------------------------------------------------------------------
test('isPublicPath bypasses auth for login, 403, health, and static assets', () => {
  assert.equal(isPublicPath('/login'), true);
  assert.equal(isPublicPath('/403'), true);
  assert.equal(isPublicPath('/api/health'), true);
  assert.equal(isPublicPath('/_next/static/chunks/abc.js'), true);
  assert.equal(isPublicPath('/favicon.ico'), true);
  assert.equal(isPublicPath('/teacher/dashboard'), false);
  assert.equal(isPublicPath('/'), false);
});

// ---------------------------------------------------------------------------
// getSessionRole — reads app_metadata first.
// ---------------------------------------------------------------------------
test('getSessionRole reads claims from app_metadata', () => {
  const user = {
    id: 'u1',
    app_metadata: {
      user_role: 'teacher',
      chain_id: 'chain-1',
      branch_id: 'branch-1',
    },
    user_metadata: {},
  } as unknown as User;

  const result = getSessionRole(user);
  assert.deepEqual(result, {
    role: 'teacher',
    chainId: 'chain-1',
    branchId: 'branch-1',
  });
});

// ---------------------------------------------------------------------------
// getSessionRole — MUST NOT trust user_metadata as a source of claims.
// user_metadata is client-writable — must NOT be a source of authorization
// claims (see review of #16). Inverted from a previous fallback assertion to
// lock in the C1 privilege-escalation fix: a user with empty `app_metadata`
// but a forged `user_metadata.user_role` must resolve to null.
// ---------------------------------------------------------------------------
test('getSessionRole rejects user_metadata as a source of claims (escalation guard)', () => {
  // user_metadata is client-writable — must NOT be a source of authorization
  // claims (see review of #16).
  const originalError = console.error;
  console.error = () => {};
  try {
    const forged = {
      id: 'u2',
      app_metadata: {},
      user_metadata: {
        user_role: 'chain_owner',
        chain_id: 'chain-attacker',
        branch_id: null,
      },
    } as unknown as User;

    assert.equal(getSessionRole(forged), null);

    // Same guard when `app_metadata` is missing the role key entirely but
    // some other server-set field is present (still must not read
    // user_metadata).
    const partial = {
      id: 'u2b',
      app_metadata: { provider: 'email' },
      user_metadata: {
        user_role: 'chain_owner',
        chain_id: 'chain-attacker',
      },
    } as unknown as User;

    assert.equal(getSessionRole(partial), null);
  } finally {
    console.error = originalError;
  }
});

// ---------------------------------------------------------------------------
// getSessionRole — null for missing user.
// ---------------------------------------------------------------------------
test('getSessionRole returns null when user is null', () => {
  assert.equal(getSessionRole(null), null);
});

// ---------------------------------------------------------------------------
// getSessionRole — null when claims are absent / invalid.
// ---------------------------------------------------------------------------
test('getSessionRole returns null for missing or invalid claim shapes', () => {
  // Suppress the structured warning emitted on this defensive path so the
  // test output stays tidy. Restore at the end.
  const originalError = console.error;
  console.error = () => {};
  try {
    const noClaims = {
      id: 'u3',
      app_metadata: {},
      user_metadata: {},
    } as unknown as User;
    assert.equal(getSessionRole(noClaims), null);

    const invalidRole = {
      id: 'u4',
      app_metadata: {
        user_role: 'super_admin', // not a valid UserRole
        chain_id: 'chain-1',
      },
      user_metadata: {},
    } as unknown as User;
    assert.equal(getSessionRole(invalidRole), null);

    const missingChain = {
      id: 'u5',
      app_metadata: {
        user_role: 'teacher',
        // chain_id intentionally missing
      },
      user_metadata: {},
    } as unknown as User;
    assert.equal(getSessionRole(missingChain), null);
  } finally {
    console.error = originalError;
  }
});
