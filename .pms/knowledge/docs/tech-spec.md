# Technical Specification: EduFlow

**Version:** 1.0  
**Status:** Design Phase  
**Last Updated:** 2026-05-19  
**Owner:** harrynggg (Harry)  
**Repository:** [harrynggg/english-center-management](https://github.com/harrynggg/english-center-management)

---

## 1. Executive Summary

EduFlow is a multi-branch English center chain management SaaS platform. This technical specification documents the confirmed technology stack, architecture decisions, environment configuration, and development standards that govern implementation.

**Core Stack:**
- **Frontend:** Next.js 14 (App Router) + React + TypeScript (strict mode) + Tailwind CSS + shadcn/ui
- **Backend:** Server Actions + Route Handlers (as needed) + Supabase (PostgreSQL)
- **Auth:** Supabase Auth with JWT custom claims
- **Deployment:** Vercel (frontend) + Supabase (backend, ap-southeast-1 region for SEA)
- **Data Visualization:** Recharts
- **Forms:** React Hook Form + Zod validation
- **Testing:** Vitest (unit) + Playwright (E2E)

---

## 2. Technology Stack Rationale

| Technology | Choice | Rationale | Alternative Considered |
|-----------|--------|-----------|------------------------|
| **Meta Framework** | Next.js 14 App Router | Server Components reduce bundle size; Vercel deployment = zero DevOps overhead; native TypeScript support; built-in API routes. | Remix (more opinionated routing; higher learning curve for team). |
| **Language** | TypeScript (strict mode) | Type safety prevents runtime errors (critical for financial calculations: commissions, credits, tuition); team familiarity; ecosystem maturity. | JavaScript (rejected: no static analysis for financial logic). |
| **Styling** | Tailwind CSS + shadcn/ui | Rapid component development; shadcn/ui = pre-built, accessible components (buttons, forms, modals); themeable. Avoids design system overhead. | CSS Modules (verbose for component-heavy UI); Bootstrap (opinionated, bloated). |
| **Database** | Supabase (PostgreSQL) | Row Level Security (RLS) enforces multi-tenant access without application logic; managed service = no DevOps; 99.9% uptime SLA. PostgreSQL = mature, ACID, supports JSON columns (audit logs). | Firebase (Realtime DB = eventual consistency; not suitable for financial transactions; no RLS equivalent). |
| **Auth** | Supabase Auth + JWT claims | Email + OTP (no passwords = simplified UX for Vietnamese market). JWT claims carry role, branch_id, chain_id (authorization on client + DB layer). Passwordless = lower support burden. | Auth0 (cost scales with users; overkill for v1). |
| **State Management** | React Server Components + client state | Minimize client state (fetch → render server). Use client state only for UI interactivity (modal open/close, form draft). Reduces hydration errors, bundle size. | Redux (overkill; v1 has simple state); MobX (more ceremony than needed). |
| **API Design** | Server Actions (mutations) + Route Handlers (reads) | Server Actions: zero-API-boilerplate mutations (form submission → server). Route Handlers: for reads requiring custom headers, streaming, large datasets. Avoids /api/v1/ folder sprawl. | GraphQL (overhead; REST sufficient for v1). |
| **Forms & Validation** | React Hook Form + Zod | Form state is ephemeral (uncontrolled); Zod runtime validation = correct payment/commission calculations. Zero-dependency form library (React Hook Form). | Formik (more boilerplate); native HTML5 validation (insufficient for business logic). |
| **Data Viz** | Recharts | React component library; zero config for common charts (line, bar, pie); responsive; composable. | Chart.js (imperative; harder to integrate with React). D3 (steep learning curve; overkill). |
| **Testing** | Vitest (unit) + Playwright (E2E) | Vitest = Vite-native, fast, Jest-compatible syntax. Playwright = cross-browser, excellent debugging (time-travel, screenshots, videos). | Jest (slower than Vitest on large suites); Cypress (heavier; slower CI). |
| **Deployment** | Vercel (frontend) + Supabase (backend) | Vercel: automatic deployments on git push; preview environments; built-in analytics. Supabase: managed PostgreSQL, auth, S3-compatible storage in one dashboard. Zero container orchestration. | AWS Lambda (cold starts; serverless complexity); DigitalOcean (DevOps burden for v1 team). |

---

## 3. Architecture Overview

### 3.1 High-Level System Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                       Client Tier (Vercel)                      │
├─────────────────────────────────────────────────────────────────┤
│  Next.js 14 App Router (TypeScript)                             │
│  ├─ React Server Components (data fetching, auth checks)        │
│  ├─ Route Handlers (/api/...) for custom reads, streaming       │
│  ├─ Server Actions (form submissions, mutations)                │
│  └─ Client Components (Tailwind + shadcn/ui)                    │
│      ├─ Dashboards (Chain Owner, Branch Manager, Accountant)    │
│      ├─ Forms (enrollment, leave request, commission)           │
│      └─ Portals (Parent, Student, Teacher)                      │
├─────────────────────────────────────────────────────────────────┤
│                      Auth Layer                                  │
│  ├─ Supabase Auth (passwordless: email + OTP)                   │
│  ├─ JWT tokens with custom claims (role, branch_id, chain_id)   │
│  └─ Session management via Supabase client                      │
├─────────────────────────────────────────────────────────────────┤
│                    API Tier (Hybrid)                             │
│  ├─ Server Actions (C-U-D: create, update, delete)              │
│  │  └─ Directly call Supabase client, validated with Zod        │
│  └─ Route Handlers (/api/...) for reads (reports, exports)      │
│      └─ Custom response (CSV, PDF, streaming)                   │
├─────────────────────────────────────────────────────────────────┤
│           Database & Backend Tier (Supabase)                    │
├─────────────────────────────────────────────────────────────────┤
│  PostgreSQL (ap-southeast-1 region)                             │
│  ├─ Multi-tenant schema: all data in one DB, partitioned by     │
│  │  chain_id + branch_id + RLS policies                         │
│  ├─ Row Level Security (RLS): every query filtered by role      │
│  ├─ Audit tables: every financial transaction logged            │
│  └─ Views: pre-materialized reports (commission, revenue)       │
│                                                                  │
│  Auth Service (Supabase Auth)                                   │
│  ├─ User profiles: email, role, branch_id, chain_id             │
│  ├─ JWT custom claims: { sub, role, branch_id, chain_id }       │
│  └─ Session refresh: automatic via Supabase client              │
│                                                                  │
│  Storage (S3-compatible)                                        │
│  └─ Student photos, enrollment contracts (PDFs)                 │
└─────────────────────────────────────────────────────────────────┘
```

### 3.2 Layer Boundaries

**Vercel Edge Tier:**
- Server Components: fetch data, authorize user, render
- Route Handlers: custom reads (CSV export, PDF generation, streaming)
- Server Actions: form submission, validation, mutation
- Client Components: interactivity only (form state, modal toggle)

**Supabase/PostgreSQL Tier:**
- RLS policies enforce authorization (no application-level checks required)
- Triggers: auto-calculate commission status, audit trail
- Views: materialized reports (revenue by branch, commission summary)

**Data Flow Pattern:**
```
User Input (Client Form)
  ↓
Server Action (Zod validation)
  ↓
Supabase Client (INSERT/UPDATE/DELETE)
  ↓
RLS Policy (denies if unauthorized)
  ↓
Database Trigger (audit log, calculate status)
  ↓
Response (JSON or error)
  ↓
Client Update (UI re-render)
```

---

## 4. Authentication & Authorization

### 4.1 Passwordless Auth (Email + OTP)

**Why:**
- Vietnamese users less familiar with password managers; OTP = simpler UX
- Reduces support burden (password resets, locked accounts)
- Supabase Auth supports OTP natively

**Flow:**
1. User enters email → Supabase sends OTP via email
2. User enters OTP → Supabase validates, returns JWT
3. JWT stored in secure httpOnly cookie (Supabase client handles)
4. Subsequent requests: JWT auto-attached to requests

**Implementation:**
```typescript
// Server Action: send OTP
export async function signInWithEmail(email: string) {
  const { error } = await supabase.auth.signInWithOtp({ email });
  if (error) throw error;
}

// Server Action: verify OTP
export async function verifyOtp(email: string, token: string) {
  const { data, error } = await supabase.auth.verifyOtp({
    email, token, type: 'email',
  });
  if (error) throw error;
  return data;
}
```

### 4.2 JWT Custom Claims

**Claims Structure:**
```json
{
  "sub": "uuid-of-user",
  "aud": "authenticated",
  "role": "branch_manager|chain_owner|accountant|teacher|sales|parent|student",
  "branch_id": "uuid-or-null",
  "chain_id": "uuid-or-null",
  "email": "user@example.com"
}
```

**Set via Supabase Auth trigger:**
- When user is created, a database trigger populates `auth.users.raw_user_meta_data` with role, branch_id, chain_id
- JWT is automatically issued with these claims
- Server-side reads these claims from `request.auth.jwt`

### 4.3 Row Level Security (RLS)

**Policy Pattern:**
```sql
-- Example: Users can view enrollments in their assigned branch only
CREATE POLICY "enrollment_branch_isolation"
  ON enrollments
  FOR SELECT
  USING (branch_id = auth.jwt() ->> 'branch_id');

-- Example: Chain owner can view all branches
CREATE POLICY "chain_owner_all_branches"
  ON enrollments
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role' = 'chain_owner') OR
    (branch_id = auth.jwt() ->> 'branch_id')
  );
```

**Applied to:**
- `enrollments`, `students`, `classes`, `attendance`, `payments`, `commissions`, `expenses`
- Every SELECT, INSERT, UPDATE, DELETE filtered by role + branch/chain ownership

---

## 5. Server Actions vs Route Handlers Decision Tree

### 5.1 When to Use Server Actions (Mutations)

**Use Server Actions for:**
- Form submissions (enrollment, payment, leave request)
- Single-step mutations (create, update, delete)
- Operations where you don't need custom response format
- Automatic form state management (React Hook Form integration)

**Example:**
```typescript
// app/actions/enrollment.ts
'use server';

export async function createEnrollment(formData: FormData) {
  const { studentId, classId, tuition } = Object.fromEntries(formData);
  
  // Validate with Zod
  const parsed = enrollmentSchema.parse({ studentId, classId, tuition });
  
  // Insert via Supabase
  const { data, error } = await supabase
    .from('enrollments')
    .insert(parsed);
  
  if (error) throw error;
  revalidatePath('/branch-manager/enrollments');
  return data;
}

// app/components/enrollment-form.tsx
export function EnrollmentForm() {
  const [pending, setPending] = useState(false);
  
  async function onSubmit(formData: FormData) {
    setPending(true);
    try {
      await createEnrollment(formData);
      toast.success('Enrollment created');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPending(false);
    }
  }
  
  return <form action={onSubmit}>...</form>;
}
```

### 5.2 When to Use Route Handlers (Custom Reads)

**Use Route Handlers for:**
- CSV/PDF export (custom response content-type)
- Streaming large datasets (attendance reports, transaction logs)
- Webhook receivers (bank reconciliation, Zalo callbacks in v2)
- Custom headers (CORS, caching)

**Example:**
```typescript
// app/api/export/misa/route.ts
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const branchId = searchParams.get('branch_id');
  const month = searchParams.get('month'); // YYYY-MM
  
  // Fetch from Supabase
  const { data: transactions, error } = await supabase
    .from('payments')
    .select('*, enrollments(student:students(name))')
    .eq('branch_id', branchId)
    .gte('created_at', `${month}-01`)
    .lt('created_at', `${month}-32`);
  
  if (error) return NextResponse.json({ error }, { status: 400 });
  
  // Format as Misa CSV
  const csv = [
    'date,account_code,description,debit,credit',
    ...transactions.map(t => 
      `${t.created_at},1000,Tuition - ${t.enrollments.student.name},0,${t.amount}`
    )
  ].join('\n');
  
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv',
      'Content-Disposition': `attachment; filename="misa_${branchId}_${month}.csv"`,
    },
  });
}
```

### 5.3 Decision Matrix

| Scenario | Use Server Action | Use Route Handler | Rationale |
|----------|-------------------|-------------------|-----------|
| Form submission (enrollment) | ✓ | ✗ | Form state managed by React Hook Form; simple response. |
| CSV export (Misa) | ✗ | ✓ | Custom content-type (text/csv); attachment header. |
| Attendance record (create) | ✓ | ✗ | Single mutation; form-backed. |
| Attendance report (read, PDF) | ✗ | ✓ | Custom PDF generation; streaming. |
| Commission approval | ✓ | ✗ | Single update; form-backed. |
| Commission history (read, list) | Server Component (RSC) | ✗ | Data fetched in RSC; no mutation needed. |
| Webhook (Zalo message callback) | ✗ | ✓ | External POST; custom validation. |

---

## 6. Environment Variables

### 6.1 Required Environment Variables

All variables stored in `.env.local` (development), `.env.production` (Vercel), or Vercel dashboard.

| Variable | Type | Required | Description | Example |
|----------|------|----------|-------------|---------|
| `NEXT_PUBLIC_SUPABASE_URL` | string | Yes | Supabase project URL (public, can be in client code). | `https://abcd1234.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | string | Yes | Supabase anonymous key for client-side operations. | `eyJhbGc...` |
| `SUPABASE_SERVICE_KEY` | string | Yes | Service role key (secret, server-only); bypasses RLS for migrations/cron jobs. | `eyJhbGc...` |
| `SUPABASE_ADMIN_WEBHOOK_SECRET` | string | No (v1) | Secret for validating Supabase webhook signatures (when implementing triggers/cron). | `wh_secret_...` |
| `NEXT_PUBLIC_APP_URL` | string | Yes | Public URL of the app (for redirects, email links). | `https://eduflow.vercel.app` (prod); `http://localhost:3000` (dev) |
| `NEXT_PUBLIC_APP_ENV` | string | Yes | Environment name for telemetry/error tracking. | `development`, `staging`, `production` |
| `SENTRY_AUTH_TOKEN` | string | No (v1) | Auth token for Sentry (error tracking integration). | `sntrys_...` |
| `SENTRY_DSN` | string | No (v1) | Sentry Data Source Name for client-side error reporting. | `https://key@sentry.io/project` |

### 6.2 Database Connection (Supabase Client)

**Created via Supabase Client Library** (no manual connection string needed):
```typescript
// lib/supabase.ts
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);

export default supabase;
```

### 6.3 Environment-Specific Configurations

**Development (.env.local):**
```
NEXT_PUBLIC_SUPABASE_URL=https://localhost:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGc...
SUPABASE_SERVICE_KEY=eyJhbGc...
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_APP_ENV=development
```

**Production (.env.production or Vercel dashboard):**
```
NEXT_PUBLIC_SUPABASE_URL=https://abcd1234.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGc...
SUPABASE_SERVICE_KEY=eyJhbGc... (secret)
NEXT_PUBLIC_APP_URL=https://eduflow.vercel.app
NEXT_PUBLIC_APP_ENV=production
SENTRY_DSN=https://...
```

---

## 7. Key Library Selections

### 7.1 React Hook Form + Zod

**Versions (pinned in package.json):**
```json
{
  "react-hook-form": "^7.48.0",
  "zod": "^3.22.4"
}
```

**Rationale:**
- **React Hook Form:** Minimal re-renders (uncontrolled components); tiny bundle size (~8KB); plays well with Server Actions
- **Zod:** Runtime validation with TypeScript inference; handles business logic validation (commission rules, credit deduction)

**Usage Pattern:**
```typescript
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import z from 'zod';

const enrollmentSchema = z.object({
  studentId: z.string().uuid(),
  classId: z.string().uuid(),
  tuition: z.number().positive('Tuition must be > 0'),
  paymentTerms: z.enum(['50_50', '100_upfront']), // VN-specific
});

type EnrollmentForm = z.infer<typeof enrollmentSchema>;

export function EnrollmentForm() {
  const form = useForm<EnrollmentForm>({
    resolver: zodResolver(enrollmentSchema),
  });

  return (
    <form onSubmit={form.handleSubmit(onSubmit)}>
      <input {...form.register('tuition')} type="number" />
      {form.formState.errors.tuition && (
        <span>{form.formState.errors.tuition.message}</span>
      )}
    </form>
  );
}
```

### 7.2 Recharts

**Version (pinned in package.json):**
```json
{
  "recharts": "^2.10.3"
}
```

**Rationale:**
- React component library; composable with Next.js RSCs
- Zero external dependencies (no D3, Chart.js overhead)
- Responsive by default
- Built-in support for common formats (line, bar, pie, area)

**Usage Pattern (Revenue Dashboard):**
```typescript
import { LineChart, Line, XAxis, YAxis, CartesianGrid } from 'recharts';

export async function RevenueChart() {
  const revenue = await supabase
    .from('payments')
    .select('created_at, amount')
    .order('created_at');

  const groupedByDate = revenue.reduce((acc, p) => {
    const date = new Date(p.created_at).toISOString().split('T')[0];
    const existing = acc.find(x => x.date === date);
    if (existing) existing.total += p.amount;
    else acc.push({ date, total: p.amount });
    return acc;
  }, []);

  return (
    <LineChart data={groupedByDate} width={600} height={300}>
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="date" />
      <YAxis />
      <Line type="monotone" dataKey="total" stroke="#8884d8" />
    </LineChart>
  );
}
```

### 7.3 shadcn/ui

**Component set (selected for v1):**
- Buttons, Input, Form, Card, Modal, Dropdown, Tabs, Table, Badge, Alert
- All based on Radix UI primitives (accessible, unstyled)
- Tailwind-compatible; copy-paste installation (no npm package)

**Rationale:**
- Pre-built accessible components (WCAG 2.1 AA compliant)
- Themeable (dark mode ready)
- No JavaScript framework dependency (pure React)
- Team can customize components as needed

**Installation:**
```bash
npx shadcn-ui@latest add button input form modal table
```

**Usage:**
```typescript
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function LoginForm() {
  return (
    <form>
      <Input placeholder="Email" />
      <Button type="submit">Sign In</Button>
    </form>
  );
}
```

---

## 8. Data Access Patterns

### 8.1 Supabase Client Singleton

**Why a singleton:**
- One instance per request; reused across Server Actions and Route Handlers
- Avoids connection pooling overhead
- Supabase client is thread-safe (uses HTTP under the hood)

**Implementation (lib/supabase.ts):**
```typescript
import { createClient } from '@supabase/supabase-js';

let supabaseClient: ReturnType<typeof createClient> | null = null;

export function getSupabaseClient() {
  if (!supabaseClient) {
    supabaseClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
  }
  return supabaseClient;
}

// Usage in Server Action
export async function getEnrollment(id: string) {
  const supabase = getSupabaseClient();
  return supabase.from('enrollments').select().eq('id', id).single();
}
```

### 8.2 RLS Context (Authorization in Database)

**All queries automatically filtered by RLS policies:**

```typescript
// This query:
const { data } = await supabase
  .from('enrollments')
  .select()
  .eq('branch_id', branchId);

// Is automatically filtered by RLS to:
// WHERE branch_id = auth.jwt() ->> 'branch_id' (if branch_manager)
// WHERE branch_id = ANY(select branch_id from branch_members) (if chain_owner)
```

**No application-level checks needed:**
- Database enforces authorization
- Even if developer forgets to validate role, RLS prevents unauthorized access
- Audit trail is complete (query logs show what was attempted)

### 8.3 Audit Tables

**Pattern: trigger on every financial transaction**

```sql
-- Trigger on payments
CREATE TRIGGER log_payment_created
  AFTER INSERT ON payments
  FOR EACH ROW
  EXECUTE FUNCTION log_audit('payment_created', NEW);

-- Audit table
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name TEXT,
  action TEXT, -- 'INSERT', 'UPDATE', 'DELETE'
  old_data JSONB,
  new_data JSONB,
  user_id UUID REFERENCES auth.users(id),
  created_at TIMESTAMP DEFAULT now()
);
```

**Queryable for compliance:**
```typescript
// Get all payment changes for a student
const { data } = await supabase
  .from('audit_logs')
  .select()
  .eq('table_name', 'payments')
  .eq('new_data->student_id', studentId)
  .order('created_at', { ascending: false });
```

---

## 9. Performance Considerations

### 9.1 Caching Strategy

**What to cache:**
- Dashboards (chain owner revenue, branch manager occupancy) — cached for 5 min
- Commission reports — cached for 1 hour (calculated nightly)
- Student attendance (immutable after session date) — cached for 1 day

**Implementation:**
```typescript
// Route Handler with caching
export async function GET(request: NextRequest) {
  const revenue = await fetchRevenue();
  
  return NextResponse.json(revenue, {
    headers: {
      'Cache-Control': 'public, max-age=300', // 5 min
    },
  });
}

// Revalidate on-demand after form submission
revalidatePath('/chain-owner/dashboard');
```

### 9.2 Database Query Optimization

**Indexes (critical for performance):**
```sql
-- Attend to these frequently filtered columns
CREATE INDEX idx_enrollments_branch_id ON enrollments(branch_id);
CREATE INDEX idx_enrollments_student_id ON enrollments(student_id);
CREATE INDEX idx_payments_enrollment_id ON payments(enrollment_id);
CREATE INDEX idx_attendance_class_id ON attendance(class_id);
CREATE INDEX idx_attendance_created_at ON attendance(created_at DESC);
CREATE INDEX idx_audit_logs_user_id ON audit_logs(user_id);
```

**Query pattern (minimize N+1):**
```typescript
// Bad: N+1 query
const enrollments = await supabase.from('enrollments').select();
for (const e of enrollments) {
  const student = await supabase
    .from('students')
    .select()
    .eq('id', e.student_id)
    .single(); // N queries
}

// Good: joined query
const enrollments = await supabase
  .from('enrollments')
  .select('*, students(name, email)'); // 1 query
```

### 9.3 Pagination (Large Datasets)

**Report exports (1000+ rows):**
```typescript
// Client-side pagination
const PAGE_SIZE = 50;

export async function getTransactions(page: number) {
  const offset = (page - 1) * PAGE_SIZE;
  return supabase
    .from('payments')
    .select()
    .range(offset, offset + PAGE_SIZE - 1);
}
```

---

## 10. Development Tooling

### 10.1 Linting & Formatting

**Setup:**
```json
{
  "eslint": "^8.50.0",
  "prettier": "^3.0.0",
  "@typescript-eslint/eslint-plugin": "^6.0.0"
}
```

**ESLint rules (no-any policy):**
```javascript
// .eslintrc.json
{
  "rules": {
    "@typescript-eslint/no-explicit-any": [
      "error",
      { "ignoreRestArgs": false, "fixToUnknown": false }
    ]
  }
}
```

**Running:**
```bash
npm run lint          # Run ESLint
npm run lint:fix      # Auto-fix
npm run format        # Prettier
```

### 10.2 TypeScript Configuration

```json
{
  "compilerOptions": {
    "strict": true,
    "noImplicitAny": true,
    "strictNullChecks": true,
    "strictFunctionTypes": true,
    "strictBindCallApply": true,
    "strictPropertyInitialization": true,
    "noImplicitThis": true,
    "alwaysStrict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "paths": {
      "@/*": ["./*"]
    }
  }
}
```

### 10.3 Testing Setup

**Vitest (unit tests):**
```typescript
// __tests__/commission.test.ts
import { describe, it, expect } from 'vitest';
import { calculateCommission } from '@/lib/commission';

describe('Commission Calculation', () => {
  it('should calculate 10% of tuition when fully paid', () => {
    const commission = calculateCommission(1000000, 1.0); // 100% paid
    expect(commission).toBe(100000);
  });

  it('should claw back commission if < 4 sessions', () => {
    const commission = calculateCommission(1000000, 1.0, {
      sessionsAttended: 2,
      enrolled: true,
    });
    expect(commission).toBe(0); // clawed back
  });
});
```

**Playwright (E2E tests):**
```typescript
// e2e/enrollment.spec.ts
import { test, expect } from '@playwright/test';

test('should create enrollment and track commission', async ({ page }) => {
  await page.goto('http://localhost:3000/login');
  await page.fill('input[type="email"]', 'sales@example.com');
  await page.click('button[type="submit"]');
  
  // Verify OTP was sent (mock in test)
  await page.fill('input[name="otp"]', '123456');
  await page.click('button:has-text("Verify")');
  
  // Navigate to create enrollment
  await page.goto('http://localhost:3000/sales/enrollments/new');
  await page.fill('input[name="studentName"]', 'Pham Van A');
  await page.fill('input[name="tuition"]', '12000000');
  await page.click('button:has-text("Create Enrollment")');
  
  // Verify commission is shown as "pending"
  await expect(page.locator('text=Commission: Pending')).toBeVisible();
});
```

---

## 11. Deployment Architecture

### 11.1 Vercel (Frontend)

**Deployment:**
- Git push to main → automatic build + deploy to vercel.app domain
- Preview environments for each PR
- Automatic rollback on build failure

**Environment variables in Vercel dashboard:**
```
NEXT_PUBLIC_SUPABASE_URL=https://abcd1234.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGc...
SUPABASE_SERVICE_KEY=xxx (secret)
NEXT_PUBLIC_APP_ENV=production
```

**Build & deployment commands:**
```
Build: next build
Start: next start
```

### 11.2 Supabase (Backend)

**Managed PostgreSQL (ap-southeast-1 region for SEA latency):**
- Auto-backups (daily, 7-day retention)
- SSL/TLS for all connections
- Row Level Security enabled by default

**Auth service:**
- Email provider configured
- Rate limiting on OTP sends (3 per hour per email)

**Storage:**
- S3-compatible bucket for student photos, PDFs
- Signed URLs for temporary access (30-min expiry by default)

### 11.3 Database Migrations

**Using Supabase Migrations:**
```bash
# Create new migration
supabase migration new add_commission_claw_back_column

# Apply to local (supabase start)
supabase db push

# Apply to production (via Supabase dashboard or CLI)
supabase db push --db-url <production-url>
```

**Rollback procedure:**
```bash
# Only for unpushed migrations
supabase migration delete <migration-name>

# For deployed migrations, create new migration to undo
supabase migration new rollback_commission_change
```

---

## 12. Error Handling & Logging

### 12.1 Server-Side Logging

**Pattern: structured logs with context**

```typescript
import { logger } from '@/lib/logger';

export async function createPayment(enrollmentId: string, amount: number) {
  try {
    logger.info('Creating payment', { enrollmentId, amount });
    
    const { data, error } = await supabase
      .from('payments')
      .insert({ enrollment_id: enrollmentId, amount });
    
    if (error) {
      logger.error('Payment creation failed', { error, enrollmentId });
      throw new Error('Failed to create payment');
    }
    
    logger.info('Payment created successfully', { paymentId: data.id });
    return data;
  } catch (err) {
    logger.error('Unexpected error in createPayment', { err, enrollmentId });
    throw err;
  }
}
```

### 12.2 Client-Side Error Boundaries

```typescript
'use client';

import { useEffect } from 'react';

export function ErrorBoundary({ error }: { error: Error }) {
  useEffect(() => {
    console.error('Error caught by boundary:', error);
    // Send to Sentry or error service
  }, [error]);

  return (
    <div className="p-4 bg-red-50 border border-red-200 rounded">
      <h2 className="text-red-800 font-bold">Something went wrong</h2>
      <p className="text-red-700">{error.message}</p>
    </div>
  );
}
```

### 12.3 Financial Transaction Validation

**Enforce invariants with Zod:**
```typescript
const paymentSchema = z.object({
  enrollmentId: z.string().uuid(),
  amount: z.number().positive('Amount must be positive'),
  method: z.enum(['cash', 'bank_transfer', 'ewallet']),
}).superRefine(async (data, ctx) => {
  // Business rule: amount cannot exceed outstanding balance
  const enrollment = await supabase
    .from('enrollments')
    .select('tuition, payments(amount)')
    .eq('id', data.enrollmentId)
    .single();
  
  const paid = enrollment.payments.reduce((sum, p) => sum + p.amount, 0);
  const outstanding = enrollment.tuition - paid;
  
  if (data.amount > outstanding) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Cannot pay ${data.amount}; outstanding is ${outstanding}`,
    });
  }
});
```

---

## 13. Code Standards

### 13.1 File Structure

```
app/
├── (auth)/
│   ├── login/
│   │   ├── page.tsx         # Login form (RSC)
│   │   └── actions.ts       # Server Actions (signInWithEmail, verifyOtp)
│   └── otp/
│       └── page.tsx         # OTP verification form
├── (dashboard)/
│   ├── chain-owner/
│   │   ├── page.tsx         # Revenue dashboard (RSC)
│   │   ├── branches/
│   │   │   └── page.tsx     # Branch list
│   │   └── reports/
│   │       └── page.tsx     # Exception reports
│   ├── branch-manager/
│   │   ├── page.tsx         # Branch dashboard
│   │   ├── classes/
│   │   │   └── schedule.tsx # Drag-drop schedule board
│   │   ├── make-up/
│   │   │   └── page.tsx     # Make-up requests
│   │   └── students/
│   │       └── [id]/
│   │           └── page.tsx # Student detail
│   └── accountant/
│       ├── page.tsx         # Accounting dashboard
│       ├── revenue/
│       ├── commissions/
│       └── export/
│           └── misa/
│               └── route.ts # CSV export endpoint
├── api/
│   ├── export/
│   │   ├── misa/
│   │   │   └── route.ts     # CSV export
│   │   └── attendance/
│   │       └── route.ts     # Attendance report PDF
│   └── webhooks/
│       └── zalo/            # v2: Zalo OA webhook
├── actions/
│   ├── enrollment.ts        # Server Actions for enrollment CRUD
│   ├── attendance.ts        # Server Actions for attendance
│   ├── commission.ts        # Commission calculation
│   └── payment.ts           # Payment recording
├── components/
│   ├── ui/                  # shadcn/ui components
│   ├── forms/
│   │   ├── enrollment-form.tsx
│   │   ├── attendance-form.tsx
│   │   └── leave-request-form.tsx
│   └── dashboards/
│       ├── chain-owner-dashboard.tsx
│       ├── branch-manager-dashboard.tsx
│       └── accountant-dashboard.tsx
├── lib/
│   ├── supabase.ts          # Supabase client singleton
│   ├── commission.ts        # Commission calculation logic
│   ├── credit.ts            # Credit deduction logic
│   ├── zod-schemas.ts       # All Zod validation schemas
│   └── logger.ts            # Structured logging
├── __tests__/
│   ├── commission.test.ts
│   ├── credit.test.ts
│   └── payment.test.ts
└── e2e/
    ├── enrollment.spec.ts
    ├── attendance.spec.ts
    └── commission.spec.ts
```

### 13.2 Naming Conventions

- **Components:** PascalCase (EnrollmentForm.tsx, ChainOwnerDashboard.tsx)
- **Functions/variables:** camelCase (calculateCommission, enrollmentSchema)
- **Server Actions files:** kebab-case (enrollment-actions.ts)
- **API routes:** kebab-case (/api/export/misa, /api/webhooks/zalo)
- **Database tables:** snake_case (enrollments, attendance_records)

### 13.3 No Magic Numbers

**Forbidden:**
```typescript
const commission = tuition * 0.1; // What is 0.1?
const isDropped = sessionsAttended < 4; // Why 4?
```

**Required:**
```typescript
const COMMISSION_RATE = 0.1; // 10% for sales consultant
const MIN_SESSIONS_FOR_COMMISSION = 4; // VN rule: claw back if < 4 sessions

const commission = tuition * COMMISSION_RATE;
const isDropped = sessionsAttended < MIN_SESSIONS_FOR_COMMISSION;
```

---

## 14. Security Checklist

- [ ] All inputs validated at system boundary (Zod schemas on Server Actions)
- [ ] No hardcoded secrets (all in env vars)
- [ ] JWT verified on every protected Route Handler
- [ ] RLS policies enforced on every table
- [ ] Sensitive fields (PII) encrypted in transit (TLS) and at rest (Supabase AES-256)
- [ ] Audit logs capture all financial transactions
- [ ] Rate limiting on auth endpoints (Supabase Auth handles OTP)
- [ ] CORS headers configured for Vercel domain only
- [ ] No console.log with sensitive data (use logger with sanitization)

---

## 15. Monitoring & Observability

### 15.1 Application Monitoring (v2+)

**Planned integrations:**
- Sentry for error tracking (JavaScript errors, server exceptions)
- PostHog for product analytics (user behavior, feature adoption)
- LogRocket for session replay (debugging user-reported issues)

### 15.2 Database Monitoring (Supabase Dashboard)

**Available now:**
- Query performance (slow queries logged)
- Auth usage (login attempts, OTP rate limiting)
- Storage usage (monthly billing basis)

---

## 16. Version Control & Collaboration

### 16.1 Branch Strategy

**Production:**
- `main` branch = production code
- All changes via pull request (code review required)
- Automatic deploy to Vercel on merge

**Development:**
- Feature branches off `main`: `feat/enrollment-form`, `fix/commission-calculation`
- Naming: `<type>/<short-description>` (e.g., `feat/zalo-oa-integration`)

### 16.2 Commit Message Format

```
<type>(<scope>): <description>

<optional body>
<optional footer>
```

**Types:** `feat`, `fix`, `refactor`, `test`, `docs`, `chore`

**Examples:**
```
feat(commission): implement claw-back rule for early dropout
fix(attendance): correct session count calculation for make-up eligibility
test(payment): add validation for outstanding balance
docs(api): document Misa CSV export format
```

**No AI references; no "enhanced" or "improved" without specifics.**

---

## 17. Roadmap Considerations

### 17.1 Next Infrastructure Changes (V2+)

1. **Zalo OA API integration** — Currently manual link; v2 will embed chat
2. **Misa API integration** — Currently CSV export; v2 will push directly
3. **Bank auto-import** — Currently manual CSV upload; v2 will sync with VietcomBank, BIDV APIs
4. **Payment processing API** — Currently links generated; v2 will embed payment form (Momo, Stripe)
5. **Mobile app** — Currently responsive web only; v2+ will ship native iOS/Android

### 17.2 Database Schema Changes (Breaking)

**Planned migrations (inform API contracts):**
- Add `claw_back_reason` enum to commissions (audit trail for why clawed back)
- Add `credit_type` enum to credits (class vs. private vs. promotion)
- Add `payment_proof` jsonb to payments (receipt upload, for accountant reconciliation)

---

## 18. Appendix: Quick Reference

### Configuration Files

| File | Purpose |
|------|---------|
| `package.json` | Dependencies, scripts |
| `tsconfig.json` | TypeScript compiler options (strict mode) |
| `.eslintrc.json` | Linting rules (no-any enforcement) |
| `.env.local` | Development environment variables |
| `vitest.config.ts` | Unit test configuration |
| `playwright.config.ts` | E2E test configuration |

### Key Directories

| Path | Contents |
|------|----------|
| `app/` | Next.js App Router structure |
| `lib/` | Reusable business logic, utilities |
| `components/` | React components (shadcn/ui + custom) |
| `__tests__/` | Unit tests (Vitest) |
| `e2e/` | End-to-end tests (Playwright) |
| `.pms/knowledge/` | Product requirements, competitive analysis |

### Useful Commands

```bash
npm install                    # Install dependencies
npm run dev                    # Start dev server (localhost:3000)
npm run build                  # Production build
npm run lint                   # Run ESLint
npm run lint:fix               # Auto-fix
npm run test                   # Run Vitest
npm run test:watch             # Watch mode
npm run test:e2e               # Run Playwright
supabase start                 # Local Supabase
supabase db push               # Apply migrations
```

---

## 19. Document History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-05-19 | harrynggg | Initial tech spec for EduFlow MVP. |

---

**End of Technical Specification v1.0**
