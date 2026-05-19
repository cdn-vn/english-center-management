#!/usr/bin/env node
// ============================================================================
// scripts/verify-rls.mjs
// End-to-end RLS verification for EduFlow against a local Supabase stack.
// ============================================================================
// Issue: #17 — Row-Level Security & Multi-Branch Isolation
// Plan:  plans/2026-05-19-rls-multibranch/high-risk/validation.md
//
// What this script does
// ---------------------
//   1. Loads NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY from
//      the process env (also walks .env.local with a tiny inline parser so
//      operators don't need a dotenv dependency).
//   2. Probes the auth endpoint. If it is unreachable, prints a SKIP line
//      and exits 0 — CI does not yet boot Supabase (see HARNESS_BACKLOG).
//   3. For each of the 7 seeded users (owner, manager.hanoi, sales, teacher,
//      accountant, parent, student) signs in via `/auth/v1/token` with the
//      shared dev password `password123!` and captures the JWT.
//   4. Issues PostgREST queries with that JWT + the anon apikey header,
//      asserting the row counts expected by the per-role visibility matrix
//      in design.md.
//   5. Prints one PASS/FAIL line per assertion. Exits non-zero on any FAIL.
//
// This is operator-runnable — see supabase/README.md for stack bootstrap.
// ============================================================================

import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

// ---------------------------------------------------------------------------
// .env.local loader (tiny, inline; ~25 lines; no dotenv dep)
// ---------------------------------------------------------------------------
function loadEnvLocal() {
  const envPath = resolve(process.cwd(), '.env.local');
  if (!existsSync(envPath)) return;
  let raw;
  try {
    raw = readFileSync(envPath, 'utf8');
  } catch {
    return;
  }
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    // Strip surrounding quotes.
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvLocal();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY     = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !ANON_KEY) {
  console.log(
    'SKIP: NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY not set ' +
      '(no .env.local). Boot the local stack and re-run.'
  );
  process.exit(0);
}

// ---------------------------------------------------------------------------
// Seed identities (mirror supabase/seed.sql)
// ---------------------------------------------------------------------------
const PASSWORD = 'password123!';
const HANOI_BRANCH = '20000000-0000-0000-0000-000000000001';
const HCMC_BRANCH  = '20000000-0000-0000-0000-000000000002';
const CHAIN_ID     = '10000000-0000-0000-0000-000000000001';

const USERS = {
  chain_owner:      { email: 'owner@eduflow.local',           uid: '00000000-0000-0000-0000-000000000001' },
  branch_manager:   { email: 'manager.hanoi@eduflow.local',   uid: '00000000-0000-0000-0000-000000000002' },
  sales_consultant: { email: 'sales@eduflow.local',           uid: '00000000-0000-0000-0000-000000000003' },
  teacher:          { email: 'teacher@eduflow.local',         uid: '00000000-0000-0000-0000-000000000004' },
  accountant:       { email: 'accountant@eduflow.local',      uid: '00000000-0000-0000-0000-000000000005' },
  parent:           { email: 'parent@eduflow.local',          uid: '00000000-0000-0000-0000-000000000006' },
  student:          { email: 'student@eduflow.local',         uid: '00000000-0000-0000-0000-000000000007' },
};

// ---------------------------------------------------------------------------
// Reachability probe
// ---------------------------------------------------------------------------
async function isReachable(url) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2000);
    const res = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: ANON_KEY },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    return res.status < 500;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Auth helpers
// ---------------------------------------------------------------------------
async function signIn(email) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: ANON_KEY,
    },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '<no-body>');
    throw new Error(`sign-in failed for ${email}: ${res.status} ${text}`);
  }
  const json = await res.json();
  if (!json?.access_token) {
    throw new Error(`sign-in for ${email} returned no access_token`);
  }
  return json.access_token;
}

function decodeJwtPayload(token) {
  try {
    const [, payload] = token.split('.');
    const buf = Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    return JSON.parse(buf.toString('utf8'));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// REST helpers
// ---------------------------------------------------------------------------
async function selectAll(jwt, table, query = '') {
  const url = `${SUPABASE_URL}/rest/v1/${table}?select=*${query ? `&${query}` : ''}`;
  const res = await fetch(url, {
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${jwt}`,
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '<no-body>');
    throw new Error(`SELECT ${table} failed: ${res.status} ${text}`);
  }
  return res.json();
}

async function insertRow(jwt, table, row) {
  const url = `${SUPABASE_URL}/rest/v1/${table}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${jwt}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify(row),
  });
  const text = await res.text().catch(() => '');
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, ok: res.ok, body: json, raw: text };
}

// ---------------------------------------------------------------------------
// Test recorder
// ---------------------------------------------------------------------------
let passed = 0;
let failed = 0;

function record(label, ok, detail) {
  if (ok) {
    passed += 1;
    console.log(`PASS  ${label}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${label}${detail ? `  -- ${detail}` : ''}`);
  }
}

function check(label, predicateOk, detail) {
  record(label, !!predicateOk, detail);
}

// ---------------------------------------------------------------------------
// Per-role assertions (mapped to validation.md AC table)
// ---------------------------------------------------------------------------
async function verifyChainOwner() {
  const jwt = await signIn(USERS.chain_owner.email);
  const claims = decodeJwtPayload(jwt) || {};
  const meta = claims.app_metadata || {};
  check(
    'chain_owner JWT app_metadata.user_role',
    meta.user_role === 'chain_owner',
    `got=${JSON.stringify(meta)}`
  );

  const branches = await selectAll(jwt, 'branches');
  // AC3 — chain owner sees both branches.
  check(
    'AC3 chain_owner sees 2 branches in chain',
    Array.isArray(branches) && branches.length === 2,
    `count=${branches?.length}`
  );

  const allInChain = branches.every((b) => b.chain_id === CHAIN_ID);
  check('chain_owner branches restricted to own chain', allInChain);

  const chains = await selectAll(jwt, 'chains');
  check(
    'chain_owner sees own chain row',
    Array.isArray(chains) && chains.length === 1 && chains[0].id === CHAIN_ID
  );
}

async function verifyBranchManager() {
  const jwt = await signIn(USERS.branch_manager.email);
  const claims = decodeJwtPayload(jwt) || {};
  const meta = claims.app_metadata || {};
  check(
    'branch_manager JWT app_metadata.user_role',
    meta.user_role === 'branch_manager',
    `got=${JSON.stringify(meta)}`
  );
  check(
    'branch_manager JWT app_metadata.branch_id = Hanoi',
    meta.branch_id === HANOI_BRANCH,
    `got=${meta.branch_id}`
  );

  // AC2 — cannot see another branch's rows.
  const otherStudents = await selectAll(
    jwt,
    'students',
    `branch_id=eq.${HCMC_BRANCH}`
  );
  check(
    'AC2 branch_manager sees 0 students in HCMC branch',
    Array.isArray(otherStudents) && otherStudents.length === 0,
    `count=${otherStudents?.length}`
  );

  const otherClasses = await selectAll(
    jwt,
    'classes',
    `branch_id=eq.${HCMC_BRANCH}`
  );
  check(
    'branch_manager sees 0 classes in HCMC branch',
    Array.isArray(otherClasses) && otherClasses.length === 0,
    `count=${otherClasses?.length}`
  );

  // AC6 — INSERT into another branch returns empty/blocked, not a 5xx.
  const writeAttempt = await insertRow(jwt, 'students', {
    chain_id: CHAIN_ID,
    branch_id: HCMC_BRANCH,
    first_name: 'RLS-Probe',
    last_name:  'CrossBranch',
  });
  // PostgREST returns 403 / 401 when RLS WITH CHECK rejects an INSERT; either
  // counts as "policy violation returns empty, not error 5xx".
  check(
    'AC6 branch_manager INSERT into HCMC blocked (not 5xx)',
    writeAttempt.status === 403 || writeAttempt.status === 401 || writeAttempt.status === 400 || writeAttempt.status === 409,
    `status=${writeAttempt.status}`
  );

  // Self-profile baseline (used by dashboard RSCs).
  const ownProfile = await selectAll(
    jwt,
    'user_profiles',
    `id=eq.${USERS.branch_manager.uid}`
  );
  check(
    'branch_manager can read own user_profile',
    Array.isArray(ownProfile) && ownProfile.length === 1
  );
}

async function verifyTeacher() {
  const jwt = await signIn(USERS.teacher.email);
  const meta = (decodeJwtPayload(jwt) || {}).app_metadata || {};
  check(
    'teacher JWT app_metadata.user_role',
    meta.user_role === 'teacher',
    `got=${JSON.stringify(meta)}`
  );

  const classes = await selectAll(jwt, 'classes');
  // AC4 — teacher only sees own classes (teacher_id = own uid).
  const allOwn = classes.every((c) => c.teacher_id === USERS.teacher.uid);
  check(
    'AC4 teacher classes all have teacher_id = self',
    allOwn,
    `rows=${classes.length}`
  );
}

async function verifyParent() {
  const jwt = await signIn(USERS.parent.email);
  const meta = (decodeJwtPayload(jwt) || {}).app_metadata || {};
  check(
    'parent JWT app_metadata.user_role',
    meta.user_role === 'parent',
    `got=${JSON.stringify(meta)}`
  );

  const students = await selectAll(jwt, 'students');
  // AC5 — parent sees only own children.
  const allOwn = students.every((s) => s.parent_id === USERS.parent.uid);
  check(
    'AC5 parent students all have parent_id = self',
    allOwn,
    `rows=${students.length}`
  );
}

async function verifyStudent() {
  const jwt = await signIn(USERS.student.email);
  const meta = (decodeJwtPayload(jwt) || {}).app_metadata || {};
  check(
    'student JWT app_metadata.user_role',
    meta.user_role === 'student',
    `got=${JSON.stringify(meta)}`
  );

  const enrollments = await selectAll(jwt, 'enrollments');
  // AC5 — student sees only own enrollments.
  const allOwn = enrollments.every((e) => e.student_id === USERS.student.uid);
  check(
    'AC5 student enrollments all have student_id = self',
    allOwn,
    `rows=${enrollments.length}`
  );
}

async function verifySalesConsultant() {
  const jwt = await signIn(USERS.sales_consultant.email);
  const meta = (decodeJwtPayload(jwt) || {}).app_metadata || {};
  check(
    'sales_consultant JWT app_metadata.user_role',
    meta.user_role === 'sales_consultant',
    `got=${JSON.stringify(meta)}`
  );

  // Sales consultant should not see HCMC enrollments.
  const otherEnrollments = await selectAll(
    jwt,
    'enrollments',
    `branch_id=eq.${HCMC_BRANCH}`
  );
  check(
    'sales_consultant sees 0 enrollments in HCMC branch',
    Array.isArray(otherEnrollments) && otherEnrollments.length === 0,
    `count=${otherEnrollments?.length}`
  );

  // Own commissions (may be zero rows in seed — assert no cross-tenant rows leak).
  const commissions = await selectAll(jwt, 'commissions');
  const allOwn = commissions.every((c) => c.user_id === USERS.sales_consultant.uid);
  check(
    'sales_consultant commissions restricted to self',
    allOwn,
    `rows=${commissions.length}`
  );
}

async function verifyAccountant() {
  const jwt = await signIn(USERS.accountant.email);
  const meta = (decodeJwtPayload(jwt) || {}).app_metadata || {};
  check(
    'accountant JWT app_metadata.user_role',
    meta.user_role === 'accountant',
    `got=${JSON.stringify(meta)}`
  );

  const branches = await selectAll(jwt, 'branches');
  check(
    'accountant sees all branches in chain',
    Array.isArray(branches) && branches.length === 2
  );

  // Accountants must not see another chain's branches (only one chain seeded
  // — this is a structural assertion: all returned rows in same chain).
  const allSameChain = branches.every((b) => b.chain_id === CHAIN_ID);
  check('accountant branches restricted to own chain', allSameChain);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  const reachable = await isReachable(SUPABASE_URL);
  if (!reachable) {
    console.log(`SKIP: local Supabase not running at ${SUPABASE_URL}`);
    process.exit(0);
  }

  console.log(`Verifying RLS against ${SUPABASE_URL}`);
  console.log('-'.repeat(72));

  const suites = [
    ['chain_owner',      verifyChainOwner],
    ['branch_manager',   verifyBranchManager],
    ['sales_consultant', verifySalesConsultant],
    ['teacher',          verifyTeacher],
    ['accountant',       verifyAccountant],
    ['parent',           verifyParent],
    ['student',          verifyStudent],
  ];

  for (const [name, fn] of suites) {
    try {
      await fn();
    } catch (err) {
      record(`${name} suite execution`, false, err?.message || String(err));
    }
  }

  console.log('-'.repeat(72));
  console.log(`Results: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('verify-rls.mjs crashed:', err);
  process.exit(2);
});
