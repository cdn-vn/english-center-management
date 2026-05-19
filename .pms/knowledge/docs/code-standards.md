# Code Standards — EduFlow

**Version:** 1.0  
**Status:** Active  
**Last Updated:** 2026-05-19  
**Owner:** harrynggg (Harry)  

---

## 1. Overview

This document establishes the code quality, structure, and architectural standards for the EduFlow project. All code must adhere to these standards before merging to `main`.

**Core Principles:**
- **YAGNI** (You Aren't Gonna Need It) — don't speculate on future needs
- **KISS** (Keep It Simple, Stupid) — prefer clarity over cleverness
- **DRY** (Don't Repeat Yourself) — avoid duplication, extract to shared modules

---

## 2. TypeScript Standards

### 2.1 Strict Mode Configuration

**tsconfig.json:**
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

**What this means:**
- Every variable must have an explicit type or be inferable
- `null` and `undefined` are tracked separately from other types
- Missing return statements in all code paths are errors
- Unused variables/imports cause build failure

### 2.2 No-Any Policy

**Rule: Use of `any` is forbidden without explicit justification.**

**Forbidden:**
```typescript
const data: any = apiResponse.data; // ❌ Bypasses type safety
function processUser(user: any) { } // ❌ No type info for caller
```

**Allowed with comment (rare):**
```typescript
// REASON: Third-party SDK (Zalo OA) provides untyped response object.
// Validate shape with zod schema before use.
const zaLoResponse: any = await zaLoSdk.sendMessage(payload);
const parsed = zaLoMessageSchema.parse(zaLoResponse);
```

**Better alternatives:**
- **Unknown third-party types:** Declare types locally via types file
  ```typescript
  // lib/types/external.ts
  export interface ZaloResponse {
    status: number;
    message: string;
    data: Record<string, unknown>;
  }
  ```

- **Generic union that should be narrowed:**
  ```typescript
  // ❌ Don't use any
  function getValue(obj: any): string { }
  
  // ✅ Use unknown and type guard
  function getValue(obj: unknown): string {
    if (typeof obj === 'object' && obj !== null && 'value' in obj) {
      return String((obj as { value: unknown }).value);
    }
    throw new Error('Invalid object shape');
  }
  ```

- **Form data with dynamic keys:**
  ```typescript
  // ✅ Use Record<string, unknown> or FormData API
  function parseFormData(formData: FormData) {
    const entries = Object.fromEntries(formData) as Record<string, unknown>;
    return enrollmentSchema.parse(entries);
  }
  ```

### 2.3 Type Import Conventions

**Use `import type` for type-only imports:**
```typescript
// ✅ Correct: Type-only import, erased at runtime
import type { EnrollmentForm } from '@/lib/types';
import { enrollmentSchema } from '@/lib/zod-schemas';

export function createEnrollment(data: EnrollmentForm) {
  return enrollmentSchema.parse(data);
}

// ❌ Wrong: Imports type and value mixed, less clear intent
import { EnrollmentForm, enrollmentSchema } from '@/lib/types';
```

**When to use `import type`:**
- TypeScript interfaces
- TypeScript type aliases
- Enums are NOT type-only (they have runtime values)

### 2.4 Naming Conventions for Types

| Category | Convention | Example |
|----------|-----------|---------|
| Interfaces | PascalCase | `UserSession`, `EnrollmentData` |
| Type aliases | PascalCase | `CommissionStatus`, `PaymentMethod` |
| Enums | PascalCase | `Role`, `PaymentStatus` |
| Generic parameters | Single letter or PascalCase | `<T>`, `<TData>` |
| Boolean variables/params | Prefix with `is`, `has`, `can`, `should` | `isValid`, `hasAccess`, `canDelete` |

**Interface vs Type:**
- **Interface:** Use for objects that may be extended or implemented
  ```typescript
  interface User {
    id: string;
    email: string;
  }
  
  interface ChainOwner extends User {
    chainId: string;
  }
  ```

- **Type:** Use for unions, primitives, or closed definitions
  ```typescript
  type Role = 'chain_owner' | 'branch_manager' | 'teacher';
  type PaymentMethod = 'cash' | 'bank_transfer' | 'ewallet';
  ```

---

## 3. File Structure & Module Boundaries

### 3.1 Directory Structure

```
app/
├── (auth)/                    # Grouped layout for auth pages
│   ├── login/
│   │   ├── page.tsx          # Login form component
│   │   └── actions.ts        # Server Actions (signInWithEmail, verifyOtp)
│   └── otp/
│       └── page.tsx          # OTP verification form
├── (dashboard)/               # Grouped layout for authenticated pages
│   ├── chain-owner/
│   │   ├── page.tsx          # Dashboard RSC
│   │   ├── branches/
│   │   │   └── page.tsx
│   │   └── reports/
│   │       └── page.tsx
│   ├── branch-manager/
│   │   ├── page.tsx
│   │   ├── classes/
│   │   │   └── schedule.tsx  # Client component
│   │   └── students/
│   │       └── [id]/
│   │           └── page.tsx
│   └── accountant/
│       ├── page.tsx
│       ├── revenue/
│       └── commissions/
├── api/
│   ├── export/
│   │   ├── misa/
│   │   │   └── route.ts      # Route Handler for CSV
│   │   └── attendance/
│   │       └── route.ts      # Route Handler for PDF
│   └── webhooks/
│       └── zalo/              # v2: Zalo OA webhook
├── actions/                   # Server Actions (grouped by domain)
│   ├── enrollment.ts
│   ├── attendance.ts
│   ├── commission.ts
│   └── payment.ts
├── components/
│   ├── ui/                    # shadcn/ui base components
│   │   ├── button.tsx
│   │   ├── input.tsx
│   │   └── ...
│   ├── forms/                 # Form components (one per file)
│   │   ├── enrollment-form.tsx
│   │   ├── attendance-form.tsx
│   │   └── leave-request-form.tsx
│   └── dashboards/            # Dashboard layouts
│       ├── chain-owner-dashboard.tsx
│       ├── branch-manager-dashboard.tsx
│       └── accountant-dashboard.tsx
├── lib/
│   ├── supabase.ts            # Supabase client singleton
│   ├── commission.ts          # Commission calculation logic
│   ├── credit.ts              # Credit deduction logic
│   ├── logger.ts              # Structured logging
│   ├── zod-schemas.ts         # All Zod validation schemas
│   ├── types/
│   │   ├── models.ts          # DB model types (User, Enrollment, etc.)
│   │   ├── api.ts             # API response/request types
│   │   └── index.ts           # Re-export common types
│   └── utils/                 # Pure utility functions
│       ├── format.ts          # String formatting
│       ├── math.ts            # Number operations
│       └── date.ts            # Date/time helpers
├── __tests__/                 # Unit tests (Vitest)
│   ├── commission.test.ts
│   ├── credit.test.ts
│   └── payment.test.ts
├── e2e/                       # End-to-end tests (Playwright)
│   ├── enrollment.spec.ts
│   ├── attendance.spec.ts
│   └── commission.spec.ts
└── middleware.ts              # Next.js middleware (auth checks)
```

### 3.2 One Concern Per File

**File size limit: 200 lines maximum** (excluding tests, comments, blank lines)

**Motivation:** Easier to read, test, maintain, and reuse.

**Examples:**

**❌ Violates 200-line rule (mixing concerns):**
```typescript
// components/EnrollmentDashboard.tsx (350 lines)
// Contains: page layout + data fetching + table rendering + form handling
// → Split into separate files

// components/EnrollmentDashboard.tsx
export async function EnrollmentDashboard() {
  return <EnrollmentTable /> + <EnrollmentForm />;
}
```

**✅ Correct (separate concerns):**
```
components/
├── enrollment-dashboard.tsx    # Layout only (20 lines)
├── enrollment-table.tsx        # Table rendering (80 lines)
├── enrollment-form.tsx         # Form with validation (120 lines)
└── utils/
    └── enrollment-utils.ts     # Data transformation helpers
```

**File structure checklist:**
- One React component per `.tsx` file
- One Server Action per `action.ts` file (or group by domain, e.g., `enrollment.ts`)
- One utility function per module in `lib/utils/`
- One Zod schema per entity in `lib/zod-schemas.ts`

### 3.3 File Naming Conventions

| File Type | Convention | Example |
|-----------|-----------|---------|
| React components | PascalCase + `.tsx` | `EnrollmentForm.tsx`, `StudentProfile.tsx` |
| Server Actions | kebab-case + `.ts` | `enrollment.ts`, `attendance.ts` |
| Utilities | kebab-case + `.ts` | `format-currency.ts`, `calculate-commission.ts` |
| Types/Interfaces | kebab-case + `.ts` | `models.ts`, `api.ts` |
| Tests | same as source + `.test.ts` | `commission.test.ts` |
| E2E tests | kebab-case + `.spec.ts` | `enrollment.spec.ts` |
| Routes | kebab-case folder names | `/api/export/misa/route.ts` |

### 3.4 Barrel Exports (index.ts) — When to Use

**✅ Appropriate use cases:**
- Exporting UI components from `components/ui/index.ts`
  ```typescript
  // components/ui/index.ts
  export { Button } from './button';
  export { Input } from './input';
  export { Modal } from './modal';
  ```

- Exporting types from `lib/types/index.ts`
  ```typescript
  // lib/types/index.ts
  export type { User } from './models';
  export type { ApiResponse } from './api';
  ```

**❌ Avoid for:**
- Server Actions (import directly: `import { createEnrollment } from '@/app/actions/enrollment'`)
- Business logic utilities (import directly: `import { calculateCommission } from '@/lib/commission'`)
- Single-file modules (just import the module directly)

**Rationale:** Barrel exports hide which module provides what. Direct imports make dependencies visible.

---

## 4. Supabase Client Singleton Pattern

### 4.1 Server-Side Client

**Always use `createServerClient` from `@supabase/ssr` in Server Components and Server Actions.**

```typescript
// lib/supabase.ts
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/types/database';

let supabaseClient: ReturnType<typeof createClient<Database>> | null = null;

/**
 * Get Supabase client instance for server-side operations.
 * Singleton pattern: reuses connection across requests.
 */
export function getSupabaseClient() {
  if (!supabaseClient) {
    supabaseClient = createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
  }
  return supabaseClient;
}

/**
 * Get Supabase client with service role (admin operations only).
 * ONLY use in migrations or cron jobs, never in application code.
 */
export function getSupabaseServiceClient() {
  if (!process.env.SUPABASE_SERVICE_KEY) {
    throw new Error('SUPABASE_SERVICE_KEY not set');
  }
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_KEY,
  );
}

// Usage in Server Action
export async function getEnrollment(id: string) {
  const supabase = getSupabaseClient();
  return supabase
    .from('enrollments')
    .select('*, students(*)')
    .eq('id', id)
    .single();
}
```

### 4.2 Client-Side Client

**Use `createBrowserClient` from `@supabase/ssr` in Client Components only.**

```typescript
// lib/supabase-browser.ts
'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '@/lib/types/database';

export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}

// Usage in Client Component
'use client';

import { createClient } from '@/lib/supabase-browser';

export function StudentList() {
  const [students, setStudents] = useState([]);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from('students')
      .select()
      .then(({ data }) => setStudents(data || []));
  }, []);

  return <ul>{students.map(s => <li key={s.id}>{s.name}</li>)}</ul>;
}
```

### 4.3 Cookie-Based Auth

**Supabase Auth handles cookies automatically; never manually set/get cookies.**

```typescript
// ✅ Correct: Supabase client manages JWT token in httpOnly cookie
const { data, error } = await supabase.auth.signInWithOtp({
  email: 'user@example.com',
});

// On subsequent requests, JWT is auto-attached
const user = await supabase.auth.getUser(); // JWT read from cookie

// ❌ Wrong: Don't manually manage cookies
const token = localStorage.getItem('token'); // ❌ Insecure (XSS-able)
const headers = { Authorization: `Bearer ${token}` }; // ❌ Manual management error-prone
```

### 4.4 Service Role Client (Admin Operations Only)

**NEVER use service role client in application code.** Only in:
- Database migrations
- Cron jobs (background tasks)
- One-time data fixes

```typescript
// ✅ Correct: Service client in migration
// migrations/add_commission_column.ts
import { getSupabaseServiceClient } from '@/lib/supabase';

async function migrate() {
  const supabase = getSupabaseServiceClient(); // Bypasses RLS
  
  // Seed initial data
  await supabase
    .from('commission_rates')
    .insert({ role: 'sales', rate: 0.1 });
}

// ❌ Wrong: Service client in Server Action
export async function approveCommission(id: string) {
  const supabase = getSupabaseServiceClient(); // ❌ Bypasses RLS
  await supabase
    .from('commissions')
    .update({ status: 'approved' })
    .eq('id', id);
}
```

### 4.5 RLS Context — Always Enforce

**Row Level Security (RLS) is your authorization layer.** Never bypass it.

```typescript
// ✅ Correct: RLS is enforced automatically based on JWT
const { data } = await supabase
  .from('enrollments')
  .select()
  .eq('branch_id', branchId);
// RLS policy filters: only enrollments visible to current user's branch

// ❌ Wrong: Trying to bypass RLS with service client in app code
const supabase = getSupabaseServiceClient();
const { data } = await supabase
  .from('enrollments')
  .select()
  .eq('branch_id', branchId); // ❌ No RLS filter; user sees all branches
```

**RLS policy pattern (must exist on every sensitive table):**
```sql
-- Every table must have RLS enabled
ALTER TABLE enrollments ENABLE ROW LEVEL SECURITY;

-- Branch-scoped access
CREATE POLICY "enrollment_branch_isolation"
  ON enrollments
  FOR SELECT
  USING (branch_id = auth.jwt() ->> 'branch_id');

-- Chain owner sees all branches in chain
CREATE POLICY "chain_owner_all_branches"
  ON enrollments
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role' = 'chain_owner') OR
    (branch_id = auth.jwt() ->> 'branch_id')
  );
```

---

## 5. Server Actions & Input Validation

### 5.1 "use server" Placement Rules

**Place `'use server'` at the top of the file (all functions in file are server-only):**
```typescript
// app/actions/enrollment.ts
'use server';

import { getSupabaseClient } from '@/lib/supabase';
import { enrollmentSchema } from '@/lib/zod-schemas';

export async function createEnrollment(formData: FormData) {
  // All functions here are server-only
  ...
}

export async function updateEnrollment(id: string, formData: FormData) {
  ...
}
```

**OR place `'use server'` on individual functions (for mixing server + client in same file):**
```typescript
// components/enrollment-form.tsx
'use client';

import { createEnrollment } from '@/app/actions/enrollment';

export function EnrollmentForm() {
  async function onSubmit(formData: FormData) {
    const result = await createEnrollment(formData); // Calls server function
    // ...
  }
  return <form action={onSubmit}> ... </form>;
}

// app/actions/enrollment.ts
'use server';

export async function createEnrollment(formData: FormData) {
  // This is server-only
}
```

### 5.2 Zod Schema Validation Pattern

**Every Server Action must have a Zod schema. No exceptions.**

```typescript
// lib/zod-schemas.ts
import z from 'zod';

// VN-specific: tuition in VND (Vietnamese Dong)
const TUITION_MIN = 1_000_000; // 1 million VND minimum
const TUITION_MAX = 500_000_000; // 500 million VND maximum

export const enrollmentSchema = z.object({
  studentId: z.string().uuid('Student ID must be valid UUID'),
  classId: z.string().uuid('Class ID must be valid UUID'),
  tuition: z
    .number()
    .min(TUITION_MIN, `Tuition must be at least ${TUITION_MIN} VND`)
    .max(TUITION_MAX, `Tuition cannot exceed ${TUITION_MAX} VND`),
  paymentTerms: z.enum(['50_50', '100_upfront'], {
    errorMap: () => ({ message: 'Payment terms must be 50/50 or 100% upfront' }),
  }),
}).strict(); // No extra fields allowed

export type EnrollmentForm = z.infer<typeof enrollmentSchema>;
```

**Use schema in Server Action:**
```typescript
// app/actions/enrollment.ts
'use server';

import { enrollmentSchema } from '@/lib/zod-schemas';
import { getSupabaseClient } from '@/lib/supabase';
import { revalidatePath } from 'next/cache';

export async function createEnrollment(formData: FormData) {
  // 1. Validate input with Zod
  const raw = Object.fromEntries(formData);
  const result = enrollmentSchema.safeParse(raw);
  
  if (!result.success) {
    return {
      error: result.error.flatten().fieldErrors,
      data: null,
    };
  }

  const validated = result.data;

  // 2. Auth check (verify session + role)
  const supabase = getSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) {
    return {
      error: { auth: 'Not authenticated' },
      data: null,
    };
  }

  // 3. Perform mutation
  try {
    const { data, error } = await supabase
      .from('enrollments')
      .insert({
        student_id: validated.studentId,
        class_id: validated.classId,
        tuition: validated.tuition,
        payment_terms: validated.paymentTerms,
        branch_id: user.user_metadata.branch_id, // From JWT claim
      })
      .select()
      .single();

    if (error) {
      return {
        error: { db: error.message },
        data: null,
      };
    }

    // 4. Revalidate cache
    revalidatePath('/branch-manager/enrollments');

    return {
      error: null,
      data: data,
    };
  } catch (err) {
    return {
      error: { unexpected: 'Failed to create enrollment' },
      data: null,
    };
  }
}
```

### 5.3 Error Return Pattern

**Never throw errors from Server Actions. Always return `{ error, data }` tuple.**

```typescript
// ✅ Correct: Return tuple
export async function createEnrollment(formData: FormData) {
  const result = enrollmentSchema.safeParse(Object.fromEntries(formData));
  
  if (!result.success) {
    return {
      error: result.error.flatten().fieldErrors,
      data: null,
    };
  }

  const { data, error } = await supabase
    .from('enrollments')
    .insert(result.data)
    .select()
    .single();

  if (error) {
    return {
      error: { db: error.message },
      data: null,
    };
  }

  return {
    error: null,
    data: data,
  };
}

// Usage in Client Component
export function EnrollmentForm() {
  async function onSubmit(formData: FormData) {
    const result = await createEnrollment(formData);
    
    if (result.error) {
      // Show field-level errors
      form.setError('tuition', { message: result.error.tuition });
    } else {
      toast.success('Enrollment created');
      navigate('/enrollments');
    }
  }

  return <form action={onSubmit}> ... </form>;
}

// ❌ Wrong: Throwing errors
export async function createEnrollment(formData: FormData) {
  const validated = enrollmentSchema.parse(Object.fromEntries(formData)); // ❌ Throws
  
  const { data, error } = await supabase
    .from('enrollments')
    .insert(validated)
    .single();

  if (error) {
    throw new Error(error.message); // ❌ Unhandled error
  }

  return data;
}
```

### 5.4 Authorization Check Pattern

**ALWAYS verify:** session + role + branch scope

```typescript
'use server';

import { getSupabaseClient } from '@/lib/supabase';

/**
 * Update enrollment (branch manager only, own branch only).
 */
export async function updateEnrollment(
  enrollmentId: string,
  formData: FormData,
) {
  const supabase = getSupabaseClient();

  // 1. Get session
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return { error: 'Not authenticated', data: null };
  }

  // 2. Verify role
  const role = user.user_metadata.role;
  if (role !== 'branch_manager' && role !== 'chain_owner') {
    return { error: 'Insufficient permissions', data: null };
  }

  // 3. Verify branch scope (RLS will also enforce, but check early)
  const branchId = user.user_metadata.branch_id;
  const { data: enrollment } = await supabase
    .from('enrollments')
    .select('branch_id')
    .eq('id', enrollmentId)
    .single();

  if (enrollment?.branch_id !== branchId && role !== 'chain_owner') {
    return { error: 'Access denied', data: null };
  }

  // 4. Proceed with mutation (RLS enforces again)
  const validated = updateEnrollmentSchema.parse(Object.fromEntries(formData));
  const { data, error } = await supabase
    .from('enrollments')
    .update(validated)
    .eq('id', enrollmentId)
    .select()
    .single();

  if (error) {
    return { error: error.message, data: null };
  }

  revalidatePath('/branch-manager/enrollments');
  return { error: null, data };
}
```

### 5.5 Server Action Template

Use this template for every new Server Action:

```typescript
'use server';

import { getSupabaseClient } from '@/lib/supabase';
import { createEnrollmentSchema } from '@/lib/zod-schemas'; // YOUR SCHEMA
import { revalidatePath } from 'next/cache';

/**
 * [DOMAIN]: [ACTION DESCRIPTION]
 * 
 * Requirements:
 * - Role: branch_manager, chain_owner
 * - Scope: own branch only (chain_owner: all branches)
 * - Validation: Zod schema (tuition > 0, class exists, etc.)
 */
export async function createEnrollment(formData: FormData) {
  // 1. Validate input
  const raw = Object.fromEntries(formData);
  const result = createEnrollmentSchema.safeParse(raw);
  
  if (!result.success) {
    return {
      error: result.error.flatten().fieldErrors,
      data: null,
    };
  }

  // 2. Auth check
  const supabase = getSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) {
    return { error: { auth: 'Not authenticated' }, data: null };
  }

  // 3. Authorization check (role + scope)
  if (!['branch_manager', 'chain_owner'].includes(user.user_metadata.role)) {
    return { error: { auth: 'Insufficient permissions' }, data: null };
  }

  // 4. Perform mutation
  try {
    const { data, error } = await supabase
      .from('enrollments')
      .insert({
        ...result.data,
        branch_id: user.user_metadata.branch_id,
      })
      .select()
      .single();

    if (error) {
      return { error: { db: error.message }, data: null };
    }

    // 5. Revalidate cache
    revalidatePath('/branch-manager/enrollments');

    return { error: null, data };
  } catch (err) {
    return {
      error: { unexpected: err instanceof Error ? err.message : 'Unknown error' },
      data: null,
    };
  }
}
```

---

## 6. Component Conventions

### 6.1 Server Components by Default

**Next.js defaults to Server Components.** Use Client Components only when needed.

```typescript
// ✅ Server Component (default, no 'use client')
// Fetches data, checks auth, renders static HTML
export async function EnrollmentList() {
  const enrollments = await getEnrollments();
  
  return (
    <ul>
      {enrollments.map(e => (
        <li key={e.id}>{e.student_name}</li>
      ))}
    </ul>
  );
}

// ❌ Unnecessary Client Component
'use client';

export function EnrollmentList() {
  const [enrollments, setEnrollments] = useState([]);
  
  useEffect(() => {
    fetchEnrollments().then(setEnrollments);
  }, []);
  
  return ...;
}
```

### 6.2 When to Add "use client"

**Use Client Components for:**
- Form state management (React Hook Form)
- Interactive UI (modals, dropdowns, tooltips)
- Real-time updates (useEffect with polling)
- Event listeners (onClick, onChange)

```typescript
'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { enrollmentSchema } from '@/lib/zod-schemas';
import { createEnrollment } from '@/app/actions/enrollment';

export function EnrollmentForm() {
  const form = useForm({
    resolver: zodResolver(enrollmentSchema),
  });

  async function onSubmit(data: EnrollmentForm) {
    const result = await createEnrollment(new FormData(Object.entries(data)));
    if (result.error) {
      form.setError('root', { message: 'Creation failed' });
    } else {
      toast.success('Enrollment created');
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)}>
      <input {...form.register('tuition')} />
      {form.formState.errors.tuition && (
        <span>{form.formState.errors.tuition.message}</span>
      )}
      <button type="submit">Create</button>
    </form>
  );
}
```

### 6.3 shadcn/ui Component Usage

**Import from `@/components/ui/` only. Never modify shadcn components directly.**

```typescript
// ✅ Correct: Import from @/components/ui/
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function LoginForm() {
  return (
    <>
      <Input placeholder="Email" />
      <Button>Sign In</Button>
    </>
  );
}

// ❌ Wrong: Modifying shadcn components
// components/ui/button.tsx
export function Button(props) {
  return <button {...props} style={{ color: 'blue', fontSize: '16px' }} />;
  // ❌ Never customize shadcn directly
}
```

**Create custom wrapper components instead:**
```typescript
// components/enrollment-submit-button.tsx
import { Button } from '@/components/ui/button';

export function EnrollmentSubmitButton({ isLoading }: { isLoading: boolean }) {
  return (
    <Button disabled={isLoading} className="w-full">
      {isLoading ? 'Creating...' : 'Create Enrollment'}
    </Button>
  );
}
```

### 6.4 Form Pattern: React Hook Form + Zod + Server Action

**Standard pattern for all forms:**

```typescript
'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { enrollmentSchema, type EnrollmentForm } from '@/lib/zod-schemas';
import { createEnrollment } from '@/app/actions/enrollment';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

export function EnrollmentForm() {
  const form = useForm<EnrollmentForm>({
    resolver: zodResolver(enrollmentSchema),
  });

  async function onSubmit(data: EnrollmentForm) {
    try {
      const formData = new FormData();
      Object.entries(data).forEach(([key, value]) => {
        formData.append(key, String(value));
      });

      const result = await createEnrollment(formData);

      if (result.error) {
        if (typeof result.error === 'object') {
          Object.entries(result.error).forEach(([field, message]) => {
            form.setError(field as any, { message: String(message) });
          });
        } else {
          toast.error(result.error);
        }
        return;
      }

      toast.success('Enrollment created successfully');
      form.reset();
    } catch (error) {
      toast.error('Unexpected error');
      console.error(error);
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
      <div>
        <label>Student ID</label>
        <Input {...form.register('studentId')} placeholder="UUID" />
        {form.formState.errors.studentId && (
          <p className="text-red-600">{form.formState.errors.studentId.message}</p>
        )}
      </div>

      <div>
        <label>Tuition (VND)</label>
        <Input
          {...form.register('tuition', { valueAsNumber: true })}
          type="number"
          placeholder="1000000"
        />
        {form.formState.errors.tuition && (
          <p className="text-red-600">{form.formState.errors.tuition.message}</p>
        )}
      </div>

      <Button type="submit" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? 'Creating...' : 'Create'}
      </Button>
    </form>
  );
}
```

---

## 7. Code Quality Standards

### 7.1 No console.log in Production Code

**Forbidden: Direct `console.log` statements**

```typescript
// ❌ Wrong
function processPayment(amount: number) {
  console.log('Processing payment:', amount); // ❌ No console.log
  
  const result = calculate(amount);
  console.log('Result:', result); // ❌ No console.log
  
  return result;
}
```

**Use structured logger instead:**

```typescript
// lib/logger.ts
import { pino } from 'pino';

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  transport:
    process.env.NODE_ENV === 'development'
      ? { target: 'pino-pretty' }
      : undefined,
});

export default logger;

// Usage
import logger from '@/lib/logger';

function processPayment(amount: number) {
  logger.info({ amount }, 'Processing payment'); // ✅ Structured log
  
  const result = calculate(amount);
  logger.info({ result }, 'Payment calculation complete'); // ✅ Structured log
  
  return result;
}
```

### 7.2 No Hardcoded Values

**All non-trivial constants must be defined as named constants.**

```typescript
// ❌ Wrong: Magic numbers
function isDropped(sessionsAttended: number): boolean {
  return sessionsAttended < 4; // What is 4?
}

const commission = tuition * 0.1; // What is 0.1?

// ✅ Correct: Named constants with rationale
const MIN_SESSIONS_FOR_COMMISSION = 4; // VN rule: claw back if < 4 sessions
const SALES_COMMISSION_RATE = 0.1; // 10% of tuition

function isDropped(sessionsAttended: number): boolean {
  return sessionsAttended < MIN_SESSIONS_FOR_COMMISSION;
}

const commission = tuition * SALES_COMMISSION_RATE;
```

**Where to define constants:**
- Business logic: `lib/constants.ts`
- UI values: component top-level or `lib/ui-constants.ts`
- Math operations: `lib/math.ts` or relevant domain file

### 7.3 Async/Await with Explicit try-catch

**Every async operation must have explicit error handling at boundaries.**

```typescript
// ✅ Correct: try-catch at boundary
export async function getEnrollment(id: string) {
  try {
    const { data, error } = await supabase
      .from('enrollments')
      .select()
      .eq('id', id)
      .single();

    if (error) {
      logger.error({ error, id }, 'Failed to fetch enrollment');
      throw new Error('Enrollment not found');
    }

    return data;
  } catch (err) {
    logger.error({ err, id }, 'Unexpected error fetching enrollment');
    throw err; // Re-throw for caller to handle
  }
}

// ❌ Wrong: No error handling
export async function getEnrollment(id: string) {
  const { data } = await supabase
    .from('enrollments')
    .select()
    .eq('id', id)
    .single();
  
  return data; // Silent failure if error occurs
}

// ❌ Wrong: Swallowing errors
export async function getEnrollment(id: string) {
  try {
    const { data } = await supabase
      .from('enrollments')
      .select()
      .eq('id', id)
      .single();
    return data;
  } catch (err) {
    // ❌ No logging, caller won't know what happened
    return null;
  }
}
```

### 7.4 Error Messages: Sanitized for Users, Full Stack in Logs

```typescript
'use server';

export async function updateCommission(id: string, status: string) {
  try {
    const { data, error } = await supabase
      .from('commissions')
      .update({ status })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      // Log full stack internally
      logger.error(
        { error: error.message, code: error.code, id, status },
        'Commission update failed',
      );

      // Return sanitized message to user
      return {
        error: 'Failed to update commission. Please contact support.',
        data: null,
      };
    }

    return { error: null, data };
  } catch (err) {
    // Log full error internally
    logger.error(
      { err: err instanceof Error ? err.stack : String(err), id, status },
      'Unexpected error updating commission',
    );

    // Return sanitized message to user
    return {
      error: 'An unexpected error occurred. Our team has been notified.',
      data: null,
    };
  }
}
```

---

## 8. Testing Standards

### 8.1 Vitest: Unit Tests

**Where:** `__tests__/` directory, same name as source file + `.test.ts`

**What to test:** Business logic (calculations, validations, transformations)

```typescript
// __tests__/commission.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { calculateCommission } from '@/lib/commission';

describe('Commission Calculation', () => {
  describe('happy path', () => {
    it('should calculate 10% commission when fully paid', () => {
      const commission = calculateCommission(1_000_000, 1.0); // 100% paid
      expect(commission).toBe(100_000);
    });

    it('should handle VND amounts correctly', () => {
      const commission = calculateCommission(12_000_000, 1.0);
      expect(commission).toBe(1_200_000);
    });
  });

  describe('claw-back rule (< 4 sessions)', () => {
    it('should claw back commission if student attends < 4 sessions', () => {
      const commission = calculateCommission(1_000_000, 1.0, {
        sessionsAttended: 2,
      });
      expect(commission).toBe(0); // Clawed back
    });

    it('should NOT claw back if >= 4 sessions', () => {
      const commission = calculateCommission(1_000_000, 1.0, {
        sessionsAttended: 4,
      });
      expect(commission).toBe(100_000); // Not clawed back
    });
  });

  describe('partial payment', () => {
    it('should reduce commission for partial payment', () => {
      const commission = calculateCommission(1_000_000, 0.5); // 50% paid
      expect(commission).toBe(50_000);
    });

    it('should not calculate commission if 0% paid', () => {
      const commission = calculateCommission(1_000_000, 0);
      expect(commission).toBe(0);
    });
  });
});
```

**Test structure (AAA):**
1. **Arrange** — set up test data
2. **Act** — call the function
3. **Assert** — verify output

### 8.2 Playwright: E2E Tests

**Where:** `e2e/` directory, kebab-case + `.spec.ts`

**What to test:** Full user workflows across UI + backend

```typescript
// e2e/enrollment.spec.ts
import { test, expect } from '@playwright/test';

test.describe('Enrollment Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Login as sales consultant
    await page.goto('http://localhost:3000/login');
    await page.fill('input[type="email"]', 'sales@example.com');
    await page.click('button[type="submit"]');
    
    // Verify OTP was sent (mocked in test environment)
    await page.fill('input[name="otp"]', '123456');
    await page.click('button:has-text("Verify")');
  });

  test('should create enrollment and calculate pending commission', async ({
    page,
  }) => {
    // Navigate to enrollment form
    await page.goto('http://localhost:3000/sales/enrollments/new');

    // Fill form
    await page.fill('input[name="studentName"]', 'Pham Van A');
    await page.fill('input[name="classId"]', '550e8400-e29b-41d4-a716-446655440000');
    await page.fill('input[name="tuition"]', '12000000');
    await page.selectOption('select[name="paymentTerms"]', '50_50');

    // Submit
    await page.click('button:has-text("Create Enrollment")');

    // Verify success
    await expect(page.locator('text=Enrollment created')).toBeVisible();

    // Verify commission shows as pending
    await page.goto('http://localhost:3000/sales/commissions');
    await expect(
      page.locator('text=Pending: 1,200,000 VND'),
    ).toBeVisible();
  });

  test('should not allow invalid tuition', async ({ page }) => {
    await page.goto('http://localhost:3000/sales/enrollments/new');
    
    // Enter invalid tuition (below minimum)
    await page.fill('input[name="tuition"]', '500000'); // < 1M minimum
    
    // Attempt submit
    await page.click('button:has-text("Create Enrollment")');

    // Verify error
    await expect(
      page.locator('text=Tuition must be at least 1,000,000 VND'),
    ).toBeVisible();
  });
});
```

### 8.3 No Mocking Supabase

**Always use a test database.** Mock only external APIs (Zalo, bank APIs).

```typescript
// ✅ Correct: Real Supabase test instance
test('should record payment and update commission', async ({ supabase }) => {
  // supabase is a test client connected to test database
  const enrollment = await supabase
    .from('enrollments')
    .insert({ student_id: 'abc', tuition: 1_000_000 })
    .select()
    .single();

  const payment = await createPayment(enrollment.id, 500_000);

  expect(payment.data.amount).toBe(500_000);
  
  // Verify database was updated
  const updated = await supabase
    .from('enrollments')
    .select()
    .eq('id', enrollment.id)
    .single();
  
  expect(updated.amount_paid).toBe(500_000);
});

// ❌ Wrong: Mocking Supabase
test('should record payment', async () => {
  const mockSupabase = {
    from: vi.fn().mockReturnValue({
      insert: vi.fn().mockResolvedValue({ data: { id: 'abc' } }),
      select: vi.fn().mockResolvedValue({ data: [] }),
    }),
  };

  const payment = await createPayment(mockSupabase, 'enrollment-1', 500_000);
  expect(payment.data.id).toBe('abc');
  // ❌ Test passes but doesn't verify real behavior
});
```

---

## 9. Git & Commit Standards

### 9.1 Commit Message Format

```
<type>(<scope>): <description>

<optional body>
<optional footer>
```

**Types:** `feat` | `fix` | `refactor` | `test` | `docs` | `chore`

**Examples:**

```
feat(commission): implement claw-back rule for early dropout

- Calculate commission only if >= 4 sessions attended
- Claw back commission if enrollment cancelled within 4 sessions
- Add audit log for claw-back events

Closes #45

fix(attendance): correct session count after make-up deduction

Previously made-up sessions were counted in total_sessions,
inflating attendance percentages. Now only original sessions count.

refactor(supabase): consolidate client initialization into singleton

Reduces connection overhead by reusing single Supabase instance
across all Server Actions and Route Handlers.

test(payment): add validation tests for outstanding balance

- Payment cannot exceed outstanding tuition
- Partial payments should update balance correctly
- Edge case: zero-balance enrollment should reject payment

docs(api): document Misa CSV export format

Accountants export monthly transactions for reconciliation.
Format matches Misa software expectations.
```

**Rules:**
- No "enhanced", "improved", or "optimized" without specifics
- No AI references
- Reference issue numbers with `Closes #123` or `Refs #123`
- Keep description line under 70 characters

---

## 10. Review Checklist

Use this checklist before submitting code for review:

- [ ] TypeScript strict mode: `npm run tsc`
- [ ] No `any` without comment: `grep -r ': any' app/ --include='*.ts*' | grep -v REASON`
- [ ] ESLint passes: `npm run lint`
- [ ] File size < 200 lines: `wc -l app/**/*.tsx app/**/*.ts`
- [ ] One concern per file (no mixed layout + data fetching)
- [ ] Zod schema for every Server Action input
- [ ] try-catch at async boundaries
- [ ] No hardcoded values (use constants)
- [ ] No `console.log` (use logger)
- [ ] RLS context enforced (no service client in app code)
- [ ] Authorization check (session + role + scope)
- [ ] Tests pass: `npm run test` (unit) + `npm run test:e2e` (E2E)
- [ ] Commit message follows format
- [ ] PR description references related issues
- [ ] Related docs updated (if applicable)

---

## 11. Common Patterns

### 11.1 Fetch Data in Server Component

```typescript
// ✅ Server Component (no 'use client')
export async function StudentList({ branchId }: { branchId: string }) {
  const supabase = getSupabaseClient();
  
  const { data: students, error } = await supabase
    .from('students')
    .select()
    .eq('branch_id', branchId);

  if (error) {
    return <div>Failed to load students</div>;
  }

  return (
    <ul>
      {students.map(s => (
        <li key={s.id}>{s.name}</li>
      ))}
    </ul>
  );
}
```

### 11.2 Form with Server Action

```typescript
'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { enrollmentSchema } from '@/lib/zod-schemas';
import { createEnrollment } from '@/app/actions/enrollment';

export function EnrollmentForm() {
  const form = useForm({
    resolver: zodResolver(enrollmentSchema),
  });

  async function onSubmit(data: any) {
    const formData = new FormData();
    Object.entries(data).forEach(([k, v]) => formData.append(k, String(v)));
    
    const result = await createEnrollment(formData);
    
    if (result.error) {
      toast.error('Failed to create');
      return;
    }
    
    toast.success('Created!');
    form.reset();
  }

  return <form onSubmit={form.handleSubmit(onSubmit)}> ... </form>;
}
```

### 11.3 Protect Route with Auth Check

```typescript
// middleware.ts
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  const user = request.auth; // Set by Supabase Auth

  // Redirect unauthenticated to login
  if (!user) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // Restrict by role (dashboard pages)
  if (request.nextUrl.pathname.startsWith('/chain-owner')) {
    if (user.role !== 'chain_owner') {
      return NextResponse.redirect(new URL('/403', request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/(dashboard)/:path*', '/api/:path*'],
};
```

---

## 12. Migration Guide (If Codebase Already Exists)

If adopting these standards on existing code:

1. **Phase 1:** Enable TypeScript strict mode + ESLint no-any (1 sprint)
2. **Phase 2:** Refactor Server Actions to use Zod validation (2 sprints)
3. **Phase 3:** Move logging from console to structured logger (1 sprint)
4. **Phase 4:** Add E2E tests for critical flows (2 sprints)

Track progress with: `npm run lint --format json | jq '.[] | select(.ruleId == "no-explicit-any") | length'`

---

## Document History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-05-19 | harrynggg | Initial code standards document for EduFlow. |

---

**End of Code Standards v1.0**
