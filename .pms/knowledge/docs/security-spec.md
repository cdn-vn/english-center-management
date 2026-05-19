# Security Specification: EduFlow

**Version:** 1.0  
**Status:** Design Phase  
**Last Updated:** 2026-05-19  
**Owner:** harrynggg (Harry)  
**Repository:** [harrynggg/english-center-management](https://github.com/harrynggg/english-center-management)

---

## 1. Executive Summary

EduFlow implements a **security-first architecture** where authorization is enforced at the database layer (Row Level Security), not the application layer. This prevents developer mistakes from compromising multi-tenant data isolation. The system uses **passwordless authentication** (email + OTP) with **JWT custom claims** to carry role and branch context through every request.

**Key Security Design:**
- Supabase Auth with email + OTP (no passwords)
- JWT custom claims: `{ role, branch_id, chain_id }`
- Row Level Security on all sensitive tables
- Audit logging for all financial transactions
- Input validation via Zod schemas
- Encrypted data in transit (TLS) and at rest (AES-256)
- PII handling rules for student/parent records

---

## 2. Authentication & JWT Custom Claims

### 2.1 JWT Claims Schema

Every JWT issued by Supabase Auth includes these custom claims:

```json
{
  "sub": "550e8400-e29b-41d4-a716-446655440000",
  "aud": "authenticated",
  "iss": "https://abcd1234.supabase.co/auth/v1",
  "role": "branch_manager",
  "branch_id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
  "chain_id": "550e8400-e29b-41d4-a716-446655440001",
  "email": "manager@englishcenter.vn",
  "email_verified": true,
  "phone_verified": false,
  "iat": 1716207600,
  "exp": 1716294000,
  "session_id": "12345678-1234-1234-1234-123456789012"
}
```

**Claims Structure:**

| Claim | Type | Required | Values | Purpose |
|-------|------|----------|--------|---------|
| `sub` | string (UUID) | Yes | User ID from `auth.users.id` | Unique user identifier |
| `aud` | string | Yes | `"authenticated"` | Audience (authenticated users only) |
| `role` | string (ENUM) | Yes | `chain_owner`, `branch_manager`, `sales_consultant`, `teacher`, `accountant`, `parent`, `student` | User role determines access scope |
| `branch_id` | string (UUID) | No | UUID or NULL | Branch assignment (NULL for chain-level roles) |
| `chain_id` | string (UUID) | Yes | UUID | Chain affiliation for multi-tenant isolation |
| `email` | string | Yes | Valid email | User email (from `auth.users.email`) |
| `email_verified` | boolean | Yes | true/false | Whether email is verified (OTP confirmed) |
| `iat` | number | Yes | Unix timestamp | Token issued at time |
| `exp` | number | Yes | Unix timestamp | Token expires (typically 24 hours) |

### 2.2 JWT Claims Injection (Supabase Trigger)

When a user is created in Supabase Auth, a PostgreSQL trigger automatically populates custom claims:

```sql
-- Trigger on auth.users insert
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  -- Extract claims from raw_user_meta_data
  -- Supabase automatically includes these in the JWT at token refresh
  UPDATE auth.users
  SET raw_user_meta_data = raw_user_meta_data || jsonb_build_object(
    'role', (SELECT role FROM user_profiles WHERE id = NEW.id)::text,
    'branch_id', (SELECT branch_id FROM user_profiles WHERE id = NEW.id)::text,
    'chain_id', (SELECT chain_id FROM user_profiles WHERE id = NEW.id)::text
  )
  WHERE id = NEW.id;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
```

**How claims flow to JWT:**

1. Admin creates user in `auth.users` with `raw_user_meta_data` containing `{ role, branch_id, chain_id }`
2. Trigger automatically updates `auth.users.raw_user_meta_data`
3. On login, Supabase Auth extracts claims from `raw_user_meta_data`
4. JWT is issued with custom claims embedded
5. Supabase client auto-includes JWT in every request header: `Authorization: Bearer <JWT>`

### 2.3 Token Lifecycle & Refresh

**Token lifetime:** 24 hours (configurable in Supabase Auth settings)

**Refresh flow:**

```typescript
// Automatic via Supabase client
const { data, error } = await supabase.auth.refreshSession();

// If token expired:
// 1. Client sends refresh_token (stored in httpOnly cookie)
// 2. Supabase issues new access_token
// 3. Client automatically uses new token for next request
// 4. No user interaction required
```

**Token verification (in Next.js middleware):**

```typescript
// middleware.ts
import { createClient } from '@supabase/supabase-js';
import { jwtVerify } from 'jose';

export async function middleware(request: NextRequest) {
  // Get JWT from httpOnly cookie
  const token = request.cookies.get('sb-auth-token')?.value;
  
  if (!token) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  
  try {
    // Verify signature with Supabase public key
    const secret = new TextEncoder().encode(process.env.SUPABASE_JWT_SECRET!);
    const { payload } = await jwtVerify(token, secret);
    
    // Extract claims
    const role = payload.role as string;
    const branchId = payload.branch_id as string;
    const chainId = payload.chain_id as string;
    
    // Pass to RSC via request.auth
    request.auth = { role, branchId, chainId };
    
  } catch (err) {
    // Token invalid or expired
    return NextResponse.redirect(new URL('/login', request.url));
  }
  
  return NextResponse.next();
}
```

### 2.4 Logout & Session Invalidation

**Logout clears JWT and refresh tokens:**

```typescript
export async function signOut() {
  const { error } = await supabase.auth.signOut();
  
  if (error) {
    logger.error('Sign out failed', { error });
    throw error;
  }
  
  // Clear httpOnly cookies (automatic via Supabase client)
  // Redirect to login
  redirect('/login');
}
```

**Revoke session (admin-initiated):**

Supabase Admin API allows revoking user sessions:

```typescript
// Server-side only (requires service role key)
const adminClient = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY!, // Secret key
  { auth: { persistSession: false } }
);

export async function revokeUserSession(userId: string) {
  // Update user's last_sign_in_at to invalidate existing sessions
  const { error } = await adminClient.auth.admin.updateUserById(userId, {
    last_sign_in_at: new Date().toISOString(),
  });
  
  if (error) {
    logger.error('Failed to revoke session', { userId, error });
    throw error;
  }
}
```

---

## 3. Row Level Security (RLS) Policies

### 3.1 RLS Enforcement Model

**Principle:** Every query is automatically filtered by RLS policies. Data is inaccessible unless a policy explicitly allows it.

**Core pattern:**

```sql
-- All tables enable RLS by default
ALTER TABLE enrollments ENABLE ROW LEVEL SECURITY;

-- Policies use JWT claims from request context
CREATE POLICY branch_manager_sees_own_branch
  ON enrollments
  FOR SELECT
  USING (branch_id = auth.jwt() ->> 'branch_id');
```

**Policy evaluation:**

```
User Query: SELECT * FROM enrollments
           ↓
Auth Middleware: Extract JWT claims { role, branch_id, chain_id }
           ↓
Database: Apply RLS policies
  IF (auth.jwt() ->> 'role') = 'branch_manager' THEN
    WHERE branch_id = (auth.jwt() ->> 'branch_id')
  ELSE IF (auth.jwt() ->> 'role') = 'chain_owner' THEN
    WHERE chain_id = (auth.jwt() ->> 'chain_id')
  ELSE IF (auth.jwt() ->> 'role') = 'accountant' THEN
    WHERE chain_id = (auth.jwt() ->> 'chain_id')
           ↓
Result: Only rows matching policy are returned
```

### 3.2 RLS Policies by Table & Role

#### **enrollments** — Tuition contracts linking students to classes

```sql
-- Branch Manager: see only own branch enrollments
CREATE POLICY "branch_manager_enrollments_select"
  ON enrollments
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'branch_manager' AND
    branch_id = (auth.jwt() ->> 'branch_id')::uuid
  );

-- Branch Manager: create enrollments in own branch
CREATE POLICY "branch_manager_enrollments_insert"
  ON enrollments
  FOR INSERT
  WITH CHECK (
    (auth.jwt() ->> 'role') = 'branch_manager' AND
    branch_id = (auth.jwt() ->> 'branch_id')::uuid
  );

-- Chain Owner: see all enrollments in chain
CREATE POLICY "chain_owner_enrollments_select"
  ON enrollments
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'chain_owner' AND
    chain_id = (auth.jwt() ->> 'chain_id')::uuid
  );

-- Accountant: see all enrollments in chain (for consolidation)
CREATE POLICY "accountant_enrollments_select"
  ON enrollments
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'accountant' AND
    chain_id = (auth.jwt() ->> 'chain_id')::uuid
  );

-- Sales Consultant: see own enrollments + all in branch
CREATE POLICY "sales_consultant_enrollments_select"
  ON enrollments
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'sales_consultant' AND
    (
      sales_consultant_id = auth.uid() OR
      branch_id = (auth.jwt() ->> 'branch_id')::uuid
    )
  );

-- Parent: see own child's enrollments
CREATE POLICY "parent_enrollments_select"
  ON enrollments
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'parent' AND
    student_id IN (
      SELECT id FROM students WHERE parent_id = auth.uid()
    )
  );

-- Student (16+): see own enrollments
CREATE POLICY "student_enrollments_select"
  ON enrollments
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'student' AND
    student_id = auth.uid()
  );
```

#### **students** — Student profile records

```sql
-- Branch Manager: see students in own branch
CREATE POLICY "branch_manager_students_select"
  ON students
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'branch_manager' AND
    branch_id = (auth.jwt() ->> 'branch_id')::uuid
  );

-- Teacher: see students in assigned classes
CREATE POLICY "teacher_students_select"
  ON students
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'teacher' AND
    id IN (
      SELECT e.student_id FROM enrollments e
      JOIN classes c ON c.id = e.class_id
      WHERE c.teacher_id = auth.uid()
    )
  );

-- Parent: see own child(ren)
CREATE POLICY "parent_own_child_select"
  ON students
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'parent' AND
    parent_id = auth.uid()
  );

-- Student: see own profile
CREATE POLICY "student_own_profile_select"
  ON students
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'student' AND
    id = auth.uid()
  );

-- Accountant: see all students in chain (for reporting)
CREATE POLICY "accountant_students_select"
  ON students
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'accountant' AND
    chain_id = (auth.jwt() ->> 'chain_id')::uuid
  );

-- Chain Owner: see all students in chain
CREATE POLICY "chain_owner_students_select"
  ON students
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'chain_owner' AND
    chain_id = (auth.jwt() ->> 'chain_id')::uuid
  );
```

#### **attendance** — Session attendance records

```sql
-- Teacher: record & view attendance for own classes
CREATE POLICY "teacher_attendance_upsert"
  ON attendance
  FOR INSERT
  WITH CHECK (
    (auth.jwt() ->> 'role') = 'teacher' AND
    class_id IN (
      SELECT id FROM classes WHERE teacher_id = auth.uid()
    )
  );

CREATE POLICY "teacher_attendance_select"
  ON attendance
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'teacher' AND
    class_id IN (
      SELECT id FROM classes WHERE teacher_id = auth.uid()
    )
  );

-- Student: see own attendance
CREATE POLICY "student_attendance_select"
  ON attendance
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'student' AND
    student_id = auth.uid()
  );

-- Parent: see child's attendance
CREATE POLICY "parent_child_attendance_select"
  ON attendance
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'parent' AND
    student_id IN (
      SELECT id FROM students WHERE parent_id = auth.uid()
    )
  );

-- Branch Manager: see attendance in own branch
CREATE POLICY "branch_manager_attendance_select"
  ON attendance
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'branch_manager' AND
    branch_id = (auth.jwt() ->> 'branch_id')::uuid
  );

-- Accountant: see attendance in chain
CREATE POLICY "accountant_attendance_select"
  ON attendance
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'accountant' AND
    chain_id = (auth.jwt() ->> 'chain_id')::uuid
  );
```

#### **payments** — Payment transaction records

```sql
-- Accountant: see all payments in chain
CREATE POLICY "accountant_payments_select"
  ON payments
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'accountant' AND
    chain_id = (auth.jwt() ->> 'chain_id')::uuid
  );

-- Accountant: create payment records
CREATE POLICY "accountant_payments_insert"
  ON payments
  FOR INSERT
  WITH CHECK (
    (auth.jwt() ->> 'role') = 'accountant' AND
    chain_id = (auth.jwt() ->> 'chain_id')::uuid
  );

-- Branch Manager: see payments in own branch
CREATE POLICY "branch_manager_payments_select"
  ON payments
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'branch_manager' AND
    branch_id = (auth.jwt() ->> 'branch_id')::uuid
  );

-- Parent: see own child's payment records
CREATE POLICY "parent_child_payments_select"
  ON payments
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'parent' AND
    enrollment_id IN (
      SELECT id FROM enrollments e
      WHERE e.student_id IN (
        SELECT id FROM students WHERE parent_id = auth.uid()
      )
    )
  );

-- Student: see own payment records
CREATE POLICY "student_payments_select"
  ON payments
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'student' AND
    enrollment_id IN (
      SELECT id FROM enrollments WHERE student_id = auth.uid()
    )
  );
```

#### **commissions** — Sales commission tracking

```sql
-- Sales Consultant: see own commissions
CREATE POLICY "sales_consultant_commissions_select"
  ON commissions
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'sales_consultant' AND
    user_id = auth.uid()
  );

-- Teacher: see own commissions (if applicable)
CREATE POLICY "teacher_commissions_select"
  ON commissions
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'teacher' AND
    user_id = auth.uid()
  );

-- Accountant: see all commissions in chain
CREATE POLICY "accountant_commissions_select"
  ON commissions
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'accountant' AND
    chain_id = (auth.jwt() ->> 'chain_id')::uuid
  );

-- Accountant: update commission status (approval)
CREATE POLICY "accountant_commissions_update"
  ON commissions
  FOR UPDATE
  USING (
    (auth.jwt() ->> 'role') = 'accountant' AND
    chain_id = (auth.jwt() ->> 'chain_id')::uuid
  );

-- Chain Owner: see all commissions in chain
CREATE POLICY "chain_owner_commissions_select"
  ON commissions
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'chain_owner' AND
    chain_id = (auth.jwt() ->> 'chain_id')::uuid
  );

-- Branch Manager: see commissions in own branch
CREATE POLICY "branch_manager_commissions_select"
  ON commissions
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'branch_manager' AND
    branch_id = (auth.jwt() ->> 'branch_id')::uuid
  );
```

#### **audit_logs** — Immutable audit trail

```sql
-- Accountant: see audit logs in chain
CREATE POLICY "accountant_audit_logs_select"
  ON audit_logs
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'accountant' AND
    chain_id = (auth.jwt() ->> 'chain_id')::uuid
  );

-- Chain Owner: see all audit logs in chain
CREATE POLICY "chain_owner_audit_logs_select"
  ON audit_logs
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'chain_owner' AND
    chain_id = (auth.jwt() ->> 'chain_id')::uuid
  );

-- Users see audit logs recording changes they made
CREATE POLICY "user_own_audit_logs_select"
  ON audit_logs
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role') IN ('chain_owner', 'accountant') AND
    user_id = auth.uid()
  );

-- Prevent updates/deletes (audit logs are immutable)
CREATE POLICY "audit_logs_no_updates"
  ON audit_logs
  FOR UPDATE USING (false);

CREATE POLICY "audit_logs_no_deletes"
  ON audit_logs
  FOR DELETE USING (false);
```

### 3.3 Testing RLS Policies

**Test with Supabase REST API and role-specific JWTs:**

```bash
# 1. Get JWT for branch_manager role
curl -X POST https://abcd1234.supabase.co/auth/v1/token?grant_type=password \
  -H "Content-Type: application/json" \
  -d '{
    "email": "manager@branch1.vn",
    "password": "otp-token-from-email"
  }'

# Response:
# {
#   "access_token": "eyJhbGc...",  # JWT with claims
#   "refresh_token": "...",
#   "expires_in": 3600
# }

# 2. Query enrollments with branch_manager JWT
curl -X GET https://abcd1234.supabase.co/rest/v1/enrollments \
  -H "Authorization: Bearer eyJhbGc..." \
  -H "apikey: NEXT_PUBLIC_SUPABASE_ANON_KEY"

# Result: Only enrollments where branch_id = manager's branch_id
# (RLS automatically filters)

# 3. Try to access different branch (should be blocked)
curl -X GET "https://abcd1234.supabase.co/rest/v1/enrollments?branch_id=eq.different-branch-uuid" \
  -H "Authorization: Bearer eyJhbGc..." \
  -H "apikey: NEXT_PUBLIC_SUPABASE_ANON_KEY"

# Result: Empty array (RLS blocks unauthorized rows)
```

**Manual test in PostgreSQL:**

```sql
-- Simulate branch_manager login
SELECT SET_CONFIG('request.jwt.claim.role', 'branch_manager', true);
SELECT SET_CONFIG('request.jwt.claim.branch_id', 'branch-1-uuid', true);

-- Query returns only branch 1 enrollments
SELECT * FROM enrollments;

-- Try to access branch 2 (fails silently, returns no rows)
SELECT * FROM enrollments WHERE branch_id = 'branch-2-uuid';
```

### 3.4 Service Role Bypass Rules

**Service role key bypasses RLS (server-only, never in client code):**

```typescript
// ✓ Server Action: Use service role for admin operations
'use server';

export async function adminCreateUser(email: string, role: string) {
  // Create with service key (bypasses RLS)
  const adminClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_KEY!, // Secret
    { auth: { persistSession: false } }
  );
  
  const { data, error } = await adminClient
    .from('user_profiles')
    .insert({ email, role, chain_id: '...' });
  
  if (error) throw error;
  return data;
}

// ✗ Client: Never use service key
// ✗ Public code: Never commit service key to git
// ✗ Environment variable: Service key ONLY in .env.local, Vercel secrets
```

---

## 4. OWASP Top-10 Mitigations

### 4.1 A01: Broken Access Control

**Risk:** Unauthorized users access data from other branches/chains.

**Mitigation:**
- RLS policies on every table (enforced at database layer)
- JWT claims carry `role`, `branch_id`, `chain_id`
- No application-level checks needed; database is source of truth
- If developer forgets to check role, RLS still prevents unauthorized access

**Implementation:**
```typescript
// Even if developer writes:
const enrollments = await supabase.from('enrollments').select();

// RLS automatically filters:
// WHERE branch_id = 'user-branch-id' (from JWT)

// Accessing enrollments from different branch returns empty array
```

---

### 4.2 A02: Cryptographic Failures

**Risk:** Sensitive data (PII, payment info) transmitted or stored unencrypted.

**Mitigations:**

**In Transit (TLS):**
- All HTTPS (auto-redirect http → https)
- TLS 1.2+ enforced
- Secure httpOnly cookies (never accessible to JavaScript)
- Never expose tokens in URL parameters

```typescript
// ✓ Store JWT in httpOnly cookie (secure)
response.cookies.set('sb-auth-token', jwtToken, {
  httpOnly: true,      // Not accessible to JavaScript
  secure: true,        // HTTPS only
  sameSite: 'strict',  // CSRF protection
  maxAge: 86400,       // 24 hours
});

// ✗ Store JWT in localStorage (vulnerable to XSS)
localStorage.setItem('jwt', jwtToken);
```

**At Rest (Supabase):**
- PostgreSQL: AES-256 encryption (managed by Supabase)
- Storage (S3): Server-side encryption
- Backups: Daily, encrypted, 7-day retention

**Sensitive Fields:**
- Student names: Encrypted in Supabase
- Parent contact: Encrypted in Supabase
- Phone numbers: Encrypted in Supabase
- Payment amounts: Logged, never stored raw payment info

```typescript
// ✓ Store payment reference + audit log
payments.insert({
  enrollment_id: '...',
  amount: 6000000,  // Amount (safe to store)
  method: 'bank_transfer',
  receipt_file: 's3://bucket/receipt.pdf'  // Receipt (S3 URL)
  // Never store: credit card, bank account, OTP
});
```

---

### 4.3 A03: Injection Attacks

**Risk:** SQL injection via unvalidated user input.

**Mitigations:**

**Parameterized Queries (Supabase client):**
```typescript
// ✓ Safe: Supabase client uses parameterized queries
const { data } = await supabase
  .from('enrollments')
  .select()
  .eq('student_id', userInput);
// Internally: SELECT * FROM enrollments WHERE student_id = $1 (param bound)

// ✗ Unsafe: Raw SQL (never do this)
const query = `SELECT * FROM enrollments WHERE student_id = '${userInput}'`;
```

**Input Validation (Zod):**
```typescript
const enrollmentSchema = z.object({
  studentId: z.string().uuid('Invalid UUID'),
  classId: z.string().uuid('Invalid UUID'),
  tuition: z.number().int().positive('Must be positive'),
});

export async function createEnrollment(data: unknown) {
  const validated = enrollmentSchema.parse(data); // Throws on invalid
  const { data: result } = await supabase
    .from('enrollments')
    .insert(validated); // Already validated
  return result;
}
```

---

### 4.4 A04: Insecure Design

**Risk:** System designed without security considerations.

**Mitigations:**
- Role-based access control (RBAC) by design
- Immutable audit trails on all financial transactions
- Non-refundable tuition enforced (cannot be reversed by accident)
- Commission state machine (pending → paid, can't skip paid status)
- Attendance locked after session date (immutable)

---

### 4.5 A05: Security Misconfiguration

**Risk:** Insecure defaults, exposed secrets, incorrect CORS headers.

**Mitigations:**

**Environment Variables Only:**
```bash
# ✓ .env.local (gitignore'd)
NEXT_PUBLIC_SUPABASE_URL=https://...
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGc...
SUPABASE_SERVICE_KEY=xxx  # Secret

# ✗ Hardcoded in code
const API_KEY = 'xxx';  // Never
```

**CORS Headers:**
```typescript
// API routes specify allowed origins
export async function GET(request: NextRequest) {
  return NextResponse.json(data, {
    headers: {
      'Access-Control-Allow-Origin': 'https://eduflow.vercel.app',
      'Access-Control-Allow-Methods': 'GET, POST',
      'Access-Control-Allow-Credentials': 'true',
    },
  });
}
```

**Content Security Policy:**
```typescript
// next.config.js
module.exports = {
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        {
          key: 'Content-Security-Policy',
          value: "default-src 'self'; script-src 'self' 'unsafe-inline';",
        },
      ],
    },
  ],
};
```

---

### 4.6 A07: Identification & Authentication Failures

**Risk:** Weak authentication, password reuse, session hijacking.

**Mitigations:**

**Passwordless Auth:**
- Email + OTP (no password to guess or reuse)
- OTP rate limited: 3 per hour per email
- OTP expires after 10 minutes

```typescript
// Passwordless flow
export async function signInWithEmail(email: string) {
  const { error } = await supabase.auth.signInWithOtp({ email });
  if (error) throw error;
  // User receives OTP via email
}

export async function verifyOtp(email: string, token: string) {
  const { data, error } = await supabase.auth.verifyOtp({
    email,
    token,
    type: 'email',
  });
  if (error) throw error;
  // JWT issued, stored in httpOnly cookie
  return data;
}
```

**Session Security:**
- JWT verified on every request (middleware)
- httpOnly cookies (not accessible to JavaScript)
- Automatic refresh (24-hour tokens)
- Logout revokes session immediately

---

## 5. PII Handling & Privacy

### 5.1 PII Definition in EduFlow

**Personal Identifiable Information (PII) includes:**

| Data | Examples | Sensitivity | Access Control |
|------|----------|-------------|-----------------|
| **Student Names** | First name, last name | High | Branch manager, teacher, accountant |
| **Parent Contact** | Email, phone, Zalo ID | High | Parent, branch manager, accountant |
| **Date of Birth** | Student age | Medium | Parent, teacher, accountant |
| **Student Email** | For 16+ self-service | Medium | Student (own), teacher, accountant |
| **Student Phone** | For 16+ self-service | Medium | Student (own), teacher, accountant |
| **Parent-Student Link** | parent_id foreign key | Medium | Parent (own child), accountant |
| **Payment Records** | Amounts, methods, dates | Low-Medium | Accountant, branch manager, student (own) |
| **Attendance Records** | Presence/absence | Low | Teacher, student (own), parent (child's) |

### 5.2 Storage Rules

**Where PII is stored:**

```sql
-- students table (encrypted at rest by Supabase)
CREATE TABLE students (
  id UUID PRIMARY KEY,
  chain_id UUID NOT NULL,
  branch_id UUID NOT NULL,
  first_name VARCHAR(100) NOT NULL,      -- PII
  last_name VARCHAR(100) NOT NULL,       -- PII
  email VARCHAR(255),                    -- PII (nullable for < 16)
  phone VARCHAR(20),                     -- PII (nullable)
  date_of_birth DATE,                    -- PII (nullable)
  parent_id UUID,                        -- PII (link to parent)
  photo_url VARCHAR(512),                -- Non-sensitive (S3 URL)
  created_at TIMESTAMP NOT NULL
);

-- Never stored unencrypted:
-- - Credit card numbers (use payment service instead)
-- - Bank account details (use payment service)
-- - Passwords (use Supabase Auth)
-- - OTP tokens (Supabase Auth manages)
```

**S3 Storage (student photos):**

```typescript
// Upload student photo
const { data, error } = await supabase.storage
  .from('student-photos')
  .upload(`${studentId}/profile.jpg`, file, {
    cacheControl: '3600',
    upsert: false,
  });

// Generate signed URL (expires in 30 minutes)
const { data: signedUrl } = await supabase.storage
  .from('student-photos')
  .createSignedUrl(`${studentId}/profile.jpg`, 1800); // 30 min

// Never expose unsigned public URLs
```

### 5.3 Access Control by Role

**Who can view PII:**

| Role | Student Names | Parent Contact | DOB | Student Email | Attendance |
|------|---------------|----------------|-----|---------------|-----------|
| **Chain Owner** | ✓ All in chain | ✗ | ✓ All | ✗ | ✓ All in chain |
| **Branch Manager** | ✓ Own branch | ✗ | ✓ Own branch | ✗ | ✓ Own branch |
| **Teacher** | ✓ Own classes | ✗ | ✓ Own classes | ✗ | ✓ Own classes |
| **Accountant** | ✓ All in chain | ✗ | ✓ All | ✗ | ✓ All in chain |
| **Parent** | ✓ Own child | ✓ N/A (is parent) | ✓ Own child | ✗ | ✓ Own child |
| **Student (16+)** | ✓ Self | ✗ | ✓ Self | ✓ Self | ✓ Self |

**RLS enforces access:**

```sql
-- Branch Manager cannot see parent contact
-- (no policy allows it)

-- Teacher can see student names only in own classes
CREATE POLICY "teacher_student_names"
  ON students FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'teacher' AND
    id IN (
      SELECT e.student_id FROM enrollments e
      JOIN classes c ON c.id = e.class_id
      WHERE c.teacher_id = auth.uid()
    )
  );

-- Parent can see only own child's full profile
CREATE POLICY "parent_own_child"
  ON students FOR SELECT
  USING (
    (auth.jwt() ->> 'role') = 'parent' AND
    parent_id = auth.uid()
  );
```

### 5.4 Data Retention & Deletion Policy

**Retention periods:**

| Data | Retain For | Reason | Deletion |
|------|-----------|--------|----------|
| **Audit logs** | 3 years | Compliance, tax | Auto-delete after 3 years |
| **Payment records** | 3 years | Tax/accounting | Auto-delete after 3 years |
| **Student records** | Until drop/graduate + 1 year | Educational history | Manual request to delete |
| **Attendance records** | 1 year | Academic performance | Auto-delete after 1 year |
| **Sensitive PII (DOB, phone)** | Until drop/graduate + 1 year | Student safety | Manual deletion on request |

**GDPR/Vietnamese Data Protection Law:**

- Users can request data export: `GET /api/export/student-data?student_id=X`
- Users can request deletion: Data marked as deleted (soft delete)
- No data transfers outside Vietnam without consent
- Data residency: Supabase ap-southeast-1 region (Singapore, SEA)

```typescript
// Data export endpoint (server-only)
export async function exportStudentData(studentId: string) {
  const supabase = createClient(...);
  
  // Verify ownership
  const { data: student } = await supabase
    .from('students')
    .select('*')
    .eq('id', studentId)
    .eq('parent_id', auth.uid()) // Parent can only export own child
    .single();
  
  if (!student) throw new Error('Unauthorized');
  
  // Export as JSON
  return {
    student,
    enrollments: await supabase.from('enrollments').select('*').eq('student_id', studentId),
    attendance: await supabase.from('attendance').select('*').eq('student_id', studentId),
    payments: await supabase.from('payments').select('*').eq('enrollment_id', 'in', enrollmentIds),
  };
}
```

---

## 6. Financial Data Controls

### 6.1 Immutability Rules

**Payment records are append-only:**

```sql
-- No UPDATE allowed on payments
CREATE POLICY "payments_no_update"
  ON payments
  FOR UPDATE USING (false);

-- No DELETE allowed on payments
CREATE POLICY "payments_no_delete"
  ON payments
  FOR DELETE USING (false);

-- Only INSERT allowed
CREATE POLICY "accountant_payments_insert"
  ON payments
  FOR INSERT
  WITH CHECK (
    (auth.jwt() ->> 'role') = 'accountant' AND
    chain_id = (auth.jwt() ->> 'chain_id')::uuid
  );
```

**If payment recorded incorrectly:**

1. Do NOT delete or update the original payment
2. Create a reversal payment (negative amount)
3. Log the reason in audit trail

```typescript
// Correct way: Create reversal
export async function reversePayment(paymentId: string, reason: string) {
  const { data: original } = await supabase
    .from('payments')
    .select('*')
    .eq('id', paymentId)
    .single();
  
  // Create reversal (negative amount)
  const { error } = await supabase
    .from('payments')
    .insert({
      enrollment_id: original.enrollment_id,
      amount: -original.amount, // Negative reversal
      method: original.method,
      status: 'completed',
      note: `Reversal of ${paymentId}: ${reason}`,
    });
  
  if (error) throw error;
}
```

### 6.2 Commission Immutability

**Commissions locked after payment:**

```sql
-- Commission status: pending → paid (no reversal)
-- Once PAID, commission is locked

CREATE POLICY "commission_no_update_after_paid"
  ON commissions
  FOR UPDATE
  USING (
    status != 'paid' AND  -- Can only update if not yet paid
    (auth.jwt() ->> 'role') = 'accountant'
  );

-- Claw-back is only exception (via trigger on enrollment.dropped)
CREATE OR REPLACE FUNCTION check_claw_back_on_drop()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'dropped' AND OLD.status != 'dropped' THEN
    UPDATE commissions
    SET claw_back = true,
        claw_back_date = CURRENT_DATE,
        claw_back_reason = 'Student dropped after ' || (
          SELECT COUNT(*) FROM attendance
          WHERE enrollment_id = NEW.id AND status = 'present'
        ) || ' sessions'
    WHERE enrollment_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

### 6.3 Audit Trail for Financial Transactions

**Every financial change logged:**

```sql
-- Trigger logs all changes to payments, commissions, expenses
CREATE OR REPLACE FUNCTION audit_financial_change()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO audit_logs (
    chain_id, table_name, action,
    old_data, new_data, user_id, ip_address
  )
  VALUES (
    COALESCE(NEW.chain_id, OLD.chain_id),
    TG_TABLE_NAME,
    TG_OP,
    to_jsonb(OLD),
    to_jsonb(NEW),
    auth.uid(),
    inet_client_addr()::text
  );
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Apply to financial tables
CREATE TRIGGER audit_payments AFTER INSERT OR UPDATE OR DELETE ON payments
  FOR EACH ROW EXECUTE FUNCTION audit_financial_change();

CREATE TRIGGER audit_commissions AFTER INSERT OR UPDATE OR DELETE ON commissions
  FOR EACH ROW EXECUTE FUNCTION audit_financial_change();

CREATE TRIGGER audit_expenses AFTER INSERT OR UPDATE OR DELETE ON expenses
  FOR EACH ROW EXECUTE FUNCTION audit_financial_change();
```

**Example audit log query:**

```sql
-- Show payment history for student
SELECT
  al.created_at,
  al.action,
  al.new_data->>'amount' as amount,
  al.new_data->>'status' as status,
  u.full_name as recorded_by
FROM audit_logs al
LEFT JOIN user_profiles u ON al.user_id = u.id
WHERE al.table_name = 'payments'
  AND al.new_data->>'enrollment_id' = 'enr-001'
ORDER BY al.created_at DESC;
```

### 6.4 Commission Calculation Verification

**Verify commission calculation after payment:**

```typescript
// Accountant dashboard: verify commission calculation
export async function verifyCommission(commissionId: string) {
  const { data: commission } = await supabase
    .from('commissions')
    .select('*, enrollments(tuition_amount)')
    .eq('id', commissionId)
    .single();
  
  // Calculate expected commission
  const rate = 0.1; // 10% (from chain settings)
  const expectedAmount = Math.floor(commission.enrollments.tuition_amount * rate);
  
  // Verify
  if (commission.earned_amount !== expectedAmount) {
    logger.warn('Commission mismatch', {
      commissionId,
      expected: expectedAmount,
      actual: commission.earned_amount,
    });
  }
  
  return {
    verified: commission.earned_amount === expectedAmount,
    expected: expectedAmount,
    actual: commission.earned_amount,
  };
}
```

---

## 7. Input Validation Strategy

### 7.1 Zod Schema Validation

**All Server Actions validate input with Zod:**

```typescript
import { z } from 'zod';

// Define schema
const enrollmentSchema = z.object({
  studentId: z.string().uuid('Invalid student ID'),
  classId: z.string().uuid('Invalid class ID'),
  tuition: z.number().int().positive('Tuition must be positive'),
  paymentTerms: z.object({
    upfrontPct: z.number().int().min(0).max(100),
    remainderDueWeek: z.number().int().positive(),
  }),
  nonRefundableAcknowledged: z.boolean().refine(
    val => val === true,
    'Must acknowledge non-refundable policy'
  ),
});

// Server Action with validation
export async function createEnrollment(formData: FormData) {
  try {
    // Parse and validate
    const data = Object.fromEntries(formData);
    const validated = enrollmentSchema.parse(data); // Throws on invalid
    
    // Insert (already validated)
    const { data: result, error } = await supabase
      .from('enrollments')
      .insert(validated);
    
    if (error) throw error;
    return result;
  } catch (err) {
    if (err instanceof z.ZodError) {
      // Return validation errors to client
      return { success: false, errors: err.flatten().fieldErrors };
    }
    throw err;
  }
}
```

### 7.2 Business Logic Validation

**Zod superRefine for cross-field validation:**

```typescript
const paymentSchema = z.object({
  enrollmentId: z.string().uuid(),
  amount: z.number().positive(),
}).superRefine(async (data, ctx) => {
  // Check business rule: cannot overpay
  const { data: enrollment } = await supabase
    .from('enrollments')
    .select('tuition_amount, payments(amount)')
    .eq('id', data.enrollmentId)
    .single();
  
  const totalPaid = enrollment.payments.reduce((sum, p) => sum + p.amount, 0);
  const outstanding = enrollment.tuition_amount - totalPaid;
  
  if (data.amount > outstanding) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Cannot pay ${data.amount}; outstanding is ${outstanding}`,
      path: ['amount'],
    });
  }
});
```

### 7.3 Field-Level Constraints

**Prevent invalid states at field level:**

```typescript
const attendanceSchema = z.object({
  enrollmentId: z.string().uuid(),
  sessionDate: z.coerce.date().max(new Date(), 'Cannot record future attendance'),
  status: z.enum(['present', 'absent', 'excused']),
  feedbackScore: z.number().int().min(1).max(10).optional(),
  feedbackComment: z.string().max(255).optional(),
});
```

---

## 8. Rate Limiting & Brute Force Protection

### 8.1 Auth Endpoint Rate Limiting

**Supabase Auth provides built-in rate limiting:**

```
OTP sign-in: Max 3 per hour per email
Failed login attempts: Rate limited after 5 attempts
```

**Custom rate limiting for API routes:**

```typescript
// Route Handler with rate limiting
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

const ratelimit = new Ratelimit({
  redis: Redis.fromEnv(),
  limiter: Ratelimit.slidingWindow(10, '1 m'), // 10 requests per minute
});

export async function GET(request: NextRequest) {
  const ip = request.ip || 'anonymous';
  const { success } = await ratelimit.limit(ip);
  
  if (!success) {
    return NextResponse.json(
      { error: 'Rate limited' },
      { status: 429 }
    );
  }
  
  // Process request
  return NextResponse.json({ data: '...' });
}
```

---

## 9. Error Handling & Information Disclosure

**Never leak sensitive info in errors:**

```typescript
// ✗ Bad: Exposes database details
try {
  await supabase.from('enrollments').insert(data);
} catch (err) {
  return { error: err.message }; // Might expose SQL details
}

// ✓ Good: Generic error message
try {
  await supabase.from('enrollments').insert(data);
} catch (err) {
  logger.error('Failed to create enrollment', { err, userId: auth.uid() });
  return { error: 'Failed to create enrollment. Please try again.' };
}
```

**Log sensitive info server-side only:**

```typescript
import winston from 'winston';

const logger = winston.createLogger({
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'error.log', level: 'error' }),
    new winston.transports.File({ filename: 'combined.log' }),
  ],
});

// Log with full context server-side
logger.error('Commission calculation failed', {
  userId: auth.uid(),
  commissionId,
  error: err.stack, // Full error in logs
  timestamp: new Date().toISOString(),
});
```

---

## 10. Security Checklist

- [ ] All JWT claims verified in middleware before request
- [ ] RLS policies enabled on all sensitive tables
- [ ] No hardcoded secrets (all in env vars)
- [ ] Service role key never exposed in client code
- [ ] Zod validation on all Server Actions
- [ ] Parameterized queries only (no raw SQL)
- [ ] Audit logs record all financial transactions
- [ ] Attendance records locked after session date
- [ ] Commission immutable after payment status = paid
- [ ] Payment records append-only (no deletes/updates)
- [ ] PII access restricted by role (RLS)
- [ ] Sensitive data never logged in error messages
- [ ] Rate limiting on auth endpoints
- [ ] CORS headers configured correctly
- [ ] TLS enforced on all endpoints
- [ ] httpOnly cookies for JWT storage
- [ ] Data residency in SEA region (ap-southeast-1)
- [ ] Daily backups configured (7-day retention)
- [ ] Password reset via email OTP only (no password)
- [ ] Session revocation available (admin function)

---

## 11. Document History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-05-19 | harrynggg | Initial security specification for EduFlow. Covers JWT claims, RLS policies, OWASP mitigations, PII handling, financial controls, input validation. |

---

**End of Security Specification v1.0**
