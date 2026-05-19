# Testing Strategy: EduFlow

**Version:** 1.0  
**Status:** Design Phase  
**Last Updated:** 2026-05-19  
**Owner:** harrynggg (Harry)  
**Repository:** [harrynggg/english-center-management](https://github.com/harrynggg/english-center-management)

---

## 1. Executive Summary

This document defines the three-tier testing strategy for EduFlow, a multi-branch English center management SaaS with critical financial transaction logic. Testing is organized into **Unit (Vitest)**, **Integration (Vitest + Supabase)**, and **E2E (Playwright)** tiers, with specific focus on business logic correctness, role-based authorization, and financial transaction integrity.

**Testing Philosophy:**
- **Business logic first**: Unit tests validate commission calculations, credit deductions, and payment status transitions before any integration.
- **Real dependencies**: Integration tests run against real Supabase test environments (no mocks) to verify RLS policies and database constraints actually work.
- **User workflows**: E2E tests execute critical multi-role scenarios (enrollment → payment → commission) using seeded test data.
- **Financial correctness**: 100% of commission, payment, and credit calculations are verified with both unit and integration coverage.

---

## 2. Testing Architecture Overview

```
┌──────────────────────────────────────────────────────────┐
│                  UNIT TESTS (Vitest)                     │
│  • Business logic functions (commission, credit)         │
│  • Zod schema validation                                │
│  • Pure functions, no I/O                               │
│  • Target: 80% coverage on business logic files         │
│  • Runs: npm run test                                   │
└──────────────────────────────────────────────────────────┘
                            ↓
┌──────────────────────────────────────────────────────────┐
│         INTEGRATION TESTS (Vitest + Supabase)            │
│  • Server Actions tested against real Supabase           │
│  • RLS policy verification (authorization checks)       │
│  • Database constraints and triggers                    │
│  • Payment status calculations                         │
│  • All Server Actions have >=1 happy path + 1 failure  │
│  • Runs: npm run test:integration                       │
└──────────────────────────────────────────────────────────┘
                            ↓
┌──────────────────────────────────────────────────────────┐
│            E2E TESTS (Playwright)                        │
│  • Critical multi-role workflows                        │
│  • Run against local dev server with seeded data        │
│  • All P1 user stories have E2E coverage               │
│  • Focus: enrollment → payment → commission flow        │
│  • Runs: npm run test:e2e                               │
└──────────────────────────────────────────────────────────┘
```

---

## 3. Unit Tests (Vitest)

### 3.1 Purpose & Scope

Unit tests validate pure business logic functions in isolation. They run fast (milliseconds), require no external dependencies, and catch bugs before they reach the database.

**Scope:**
- Commission calculation logic (earned, pending, paid, clawed-back states)
- Credit balance calculations (add on absence, deduct on makeup)
- Payment status determination (unpaid → partial → fully paid)
- Enrollment status transitions
- Zod schema validation for critical inputs

**Out of Scope:**
- Database queries (use Integration tests instead)
- HTTP requests (use Playwright E2E instead)
- React component rendering (use Playwright E2E instead)

### 3.2 Critical Business Logic to Test

#### **Commission Calculation**

**Function: `calculateCommission(tuitionAmount: number, rate: number, state?: CommissionState): number`**

Calculates earned commission amount.

```typescript
// __tests__/lib/commission.test.ts
import { describe, it, expect } from 'vitest';
import { calculateCommission } from '@/lib/commission';

describe('Commission Calculation', () => {
  it('should calculate commission as percentage of tuition when fully paid', () => {
    const commission = calculateCommission(
      12_000_000, // 120K VND tuition
      0.1,        // 10% commission rate
      { paidStatus: 'fully_paid', sessionsAttended: 5 }
    );
    expect(commission).toBe(1_200_000); // 12M * 10% = 1.2M
  });

  it('should return 0 commission when unpaid', () => {
    const commission = calculateCommission(
      12_000_000,
      0.1,
      { paidStatus: 'unpaid', sessionsAttended: 5 }
    );
    expect(commission).toBe(0); // Not yet paid
  });

  it('should apply claw-back (return 0) if < 4 sessions attended', () => {
    const commission = calculateCommission(
      12_000_000,
      0.1,
      { paidStatus: 'fully_paid', sessionsAttended: 2, enrolled: true }
    );
    expect(commission).toBe(0); // Clawed back
  });

  it('should allow commission if exactly 4 sessions (at threshold)', () => {
    const commission = calculateCommission(
      12_000_000,
      0.1,
      { paidStatus: 'fully_paid', sessionsAttended: 4 }
    );
    expect(commission).toBe(1_200_000); // At threshold, not clawed back
  });

  it('should handle zero commission rate', () => {
    const commission = calculateCommission(
      12_000_000,
      0,
      { paidStatus: 'fully_paid', sessionsAttended: 5 }
    );
    expect(commission).toBe(0);
  });

  it('should handle large tuition amounts (avoid overflow)', () => {
    const commission = calculateCommission(
      500_000_000, // 5 billion VND
      0.15,
      { paidStatus: 'fully_paid', sessionsAttended: 10 }
    );
    expect(commission).toBe(75_000_000); // 500M * 15%
  });
});
```

#### **Credit Deduction Logic**

**Function: `deductCredit(currentBalance: number, reason: string): { newBalance: number; isValid: boolean }`**

Validates and deducts a credit from student balance.

```typescript
// __tests__/lib/credit.test.ts
import { describe, it, expect } from 'vitest';
import { deductCredit } from '@/lib/credit';

describe('Credit Deduction', () => {
  it('should deduct 1 credit when balance >= 1', () => {
    const result = deductCredit(5, 'makeup_session');
    expect(result.newBalance).toBe(4);
    expect(result.isValid).toBe(true);
  });

  it('should reject deduction when balance = 0', () => {
    const result = deductCredit(0, 'makeup_session');
    expect(result.newBalance).toBe(0);
    expect(result.isValid).toBe(false); // Cannot deduct
  });

  it('should reject deduction when balance < 0 (edge case)', () => {
    const result = deductCredit(-1, 'makeup_session');
    expect(result.newBalance).toBe(-1);
    expect(result.isValid).toBe(false);
  });

  it('should deduct exactly 1 credit (not fractional)', () => {
    const result = deductCredit(2.5, 'makeup_session');
    expect(result.newBalance).toBe(1.5); // Deducts 1
    expect(result.isValid).toBe(true);
  });

  it('should track reason for audit trail', () => {
    const result = deductCredit(3, 'makeup_for_absence_2026-05-15');
    expect(result.reason).toBe('makeup_for_absence_2026-05-15');
  });
});
```

#### **Payment Status Determination**

**Function: `determinePaymentStatus(tuitionAmount: number, totalPaid: number): PaymentStatus`**

Determines enrollment payment status (unpaid | partial | fully_paid).

```typescript
// __tests__/lib/payment.test.ts
import { describe, it, expect } from 'vitest';
import { determinePaymentStatus } from '@/lib/payment';

describe('Payment Status Determination', () => {
  it('should be unpaid when total paid = 0', () => {
    const status = determinePaymentStatus(12_000_000, 0);
    expect(status).toBe('unpaid');
  });

  it('should be partial when 0 < paid < tuition', () => {
    const status = determinePaymentStatus(12_000_000, 6_000_000);
    expect(status).toBe('partial');
  });

  it('should be fully_paid when paid >= tuition', () => {
    const status = determinePaymentStatus(12_000_000, 12_000_000);
    expect(status).toBe('fully_paid');
  });

  it('should be fully_paid when overpaid (paid > tuition)', () => {
    const status = determinePaymentStatus(12_000_000, 13_000_000);
    expect(status).toBe('fully_paid'); // No refund scenario
  });

  it('should handle minimal payment (just entered partial)', () => {
    const status = determinePaymentStatus(12_000_000, 1);
    expect(status).toBe('partial');
  });

  it('should handle minimum threshold for fully_paid', () => {
    const status = determinePaymentStatus(12_000_000, 11_999_999);
    expect(status).toBe('partial'); // Not yet fully paid
  });
});
```

#### **Claw-Back Eligibility**

**Function: `shouldClawBack(sessionsAttended: number, threshold: number = 4): boolean`**

Determines if commission should be clawed back based on sessions attended.

```typescript
// __tests__/lib/claw-back.test.ts
import { describe, it, expect } from 'vitest';
import { shouldClawBack } from '@/lib/commission';

describe('Commission Claw-Back', () => {
  it('should claw back if sessions attended < 4 (default threshold)', () => {
    expect(shouldClawBack(0)).toBe(true);
    expect(shouldClawBack(1)).toBe(true);
    expect(shouldClawBack(2)).toBe(true);
    expect(shouldClawBack(3)).toBe(true);
  });

  it('should NOT claw back if sessions attended >= 4', () => {
    expect(shouldClawBack(4)).toBe(false);
    expect(shouldClawBack(5)).toBe(false);
    expect(shouldClawBack(100)).toBe(false);
  });

  it('should support custom threshold', () => {
    expect(shouldClawBack(2, 3)).toBe(true);  // 2 < 3
    expect(shouldClawBack(3, 3)).toBe(false); // 3 >= 3
  });

  it('should handle negative sessions as clawed back', () => {
    expect(shouldClawBack(-1)).toBe(true); // Invalid state
  });
});
```

#### **Zod Validation Schemas**

**Schema: `enrollmentSchema`**

Validates enrollment form data with business rule constraints.

```typescript
// __tests__/lib/zod-schemas.test.ts
import { describe, it, expect } from 'vitest';
import { enrollmentSchema } from '@/lib/zod-schemas';

describe('Enrollment Validation Schema', () => {
  it('should accept valid enrollment data', () => {
    const data = {
      studentId: '550e8400-e29b-41d4-a716-446655440000',
      classId: '550e8400-e29b-41d4-a716-446655440001',
      tuition: 12_000_000,
      paymentTerms: { upfrontPct: 50, remainderDueWeek: 4 },
    };
    const result = enrollmentSchema.safeParse(data);
    expect(result.success).toBe(true);
  });

  it('should reject tuition < 0', () => {
    const data = {
      studentId: '550e8400-e29b-41d4-a716-446655440000',
      classId: '550e8400-e29b-41d4-a716-446655440001',
      tuition: -100,
      paymentTerms: { upfrontPct: 50, remainderDueWeek: 4 },
    };
    const result = enrollmentSchema.safeParse(data);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toContain('positive');
  });

  it('should reject invalid UUID', () => {
    const data = {
      studentId: 'not-a-uuid',
      classId: '550e8400-e29b-41d4-a716-446655440001',
      tuition: 12_000_000,
      paymentTerms: { upfrontPct: 50, remainderDueWeek: 4 },
    };
    const result = enrollmentSchema.safeParse(data);
    expect(result.success).toBe(false);
  });

  it('should validate payment terms logic (upfront % + remainder %)', () => {
    const data = {
      studentId: '550e8400-e29b-41d4-a716-446655440000',
      classId: '550e8400-e29b-41d4-a716-446655440001',
      tuition: 12_000_000,
      paymentTerms: { upfrontPct: 150, remainderDueWeek: 4 }, // Invalid: > 100%
    };
    const result = enrollmentSchema.safeParse(data);
    expect(result.success).toBe(false);
  });
});
```

### 3.3 Unit Test Structure & Conventions

**File organization:**
```
lib/
├── commission.ts           # Commission logic
├── credit.ts               # Credit logic
├── payment.ts              # Payment status logic
└── zod-schemas.ts          # Validation schemas

__tests__/
├── lib/
│   ├── commission.test.ts
│   ├── credit.test.ts
│   ├── payment.test.ts
│   └── zod-schemas.test.ts
```

**Test naming convention:**
```typescript
describe('Feature Name', () => {
  it('should [expected behavior] when [condition]', () => {
    // Arrange
    const input = ...;
    
    // Act
    const result = functionUnderTest(input);
    
    // Assert
    expect(result).toBe(expectedValue);
  });
});
```

**Test data factories (for reuse):**
```typescript
// __tests__/factories.ts
export const createMockEnrollment = (overrides?: Partial<Enrollment>) => ({
  id: '550e8400-e29b-41d4-a716-446655440000',
  studentId: '550e8400-e29b-41d4-a716-446655440001',
  classId: '550e8400-e29b-41d4-a716-446655440002',
  tuition: 12_000_000,
  paymentTerms: { upfrontPct: 50, remainderDueWeek: 4 },
  status: 'active',
  paymentStatus: 'unpaid',
  sessionsAttended: 0,
  ...overrides,
});
```

### 3.4 Coverage Targets

| Business Logic File | Target Coverage | Critical Functions |
|-------------------|-----------------|-------------------|
| `lib/commission.ts` | 95% | `calculateCommission`, `shouldClawBack`, `updateCommissionStatus` |
| `lib/credit.ts` | 90% | `deductCredit`, `addCreditOnAbsence` |
| `lib/payment.ts` | 95% | `determinePaymentStatus`, `unlockCommissionOnFullPayment` |
| `lib/zod-schemas.ts` | 85% | All Zod schemas for financial inputs |

**Total Unit Test Target: 80% line coverage on all business logic files**

---

## 4. Integration Tests (Vitest + Supabase)

### 4.1 Purpose & Scope

Integration tests execute Server Actions against a real Supabase test environment. They verify that:
- RLS policies correctly filter data by role
- Database triggers auto-calculate state (commission, payment status, credits)
- Constraints prevent invalid states
- Multi-step workflows (payment → commission unlock) work end-to-end

**No mocking**: Per code standards policy, all integrations use real Supabase test project.

### 4.2 Test Environment Setup

**1. Supabase Test Project**

Create a separate Supabase project for testing (or use a branch of production):
```bash
# Create test project in Supabase dashboard
# Copy connection strings to .env.test.local
NEXT_PUBLIC_SUPABASE_TEST_URL=https://test-project.supabase.co
NEXT_PUBLIC_SUPABASE_TEST_ANON_KEY=xxx
SUPABASE_TEST_SERVICE_KEY=xxx
```

**2. Test Data Seeding**

Before each integration test suite, seed test data:
```typescript
// __tests__/integration/setup.ts
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_TEST_URL!,
  process.env.SUPABASE_TEST_SERVICE_KEY!
);

export async function setupTestData() {
  // Create test chain
  const { data: chain } = await supabase
    .from('chains')
    .insert({ name: 'Test Chain', owner_id: 'test-owner-uuid' })
    .select()
    .single();

  // Create test branch
  const { data: branch } = await supabase
    .from('branches')
    .insert({ chain_id: chain.id, name: 'Test Branch', status: 'active' })
    .select()
    .single();

  // Create test users (various roles)
  const { data: chainOwner } = await supabase
    .from('user_profiles')
    .insert({
      id: 'chain-owner-uuid',
      chain_id: chain.id,
      role: 'chain_owner',
      email: 'owner@test.vn',
      full_name: 'Test Owner',
    })
    .select()
    .single();

  // ... more setup

  return { chain, branch, chainOwner, ... };
}

export async function teardownTestData(ids: string[]) {
  // Clean up after tests
  for (const id of ids) {
    await supabase.from('enrollments').delete().eq('id', id);
  }
}
```

**3. Test Isolation**

Each test runs in a transaction that rolls back:
```typescript
describe('Integration: Payment & Commission', () => {
  let testData: any;

  beforeAll(async () => {
    testData = await setupTestData();
  });

  afterEach(async () => {
    // Rollback transaction (or delete created records)
    await teardownTestData(testData.createdIds);
  });

  it('should unlock commission when enrollment becomes fully paid', async () => {
    // Test body
  });
});
```

### 4.3 Critical Integration Tests

#### **Enrollment Creation with Commission Trigger**

**Test: Commission is auto-calculated on enrollment**

```typescript
// __tests__/integration/enrollment-commission.test.ts
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { createEnrollment } from '@/app/actions/enrollment';
import { setupTestData, teardownTestData } from './setup';

describe('Integration: Enrollment & Commission', () => {
  let testData: any;

  beforeAll(async () => {
    testData = await setupTestData();
  });

  afterEach(async () => {
    await teardownTestData(testData.createdIds);
  });

  it('should create enrollment and auto-generate pending commission', async () => {
    // Arrange
    const enrollmentInput = {
      studentId: testData.student.id,
      classId: testData.class.id,
      tuition: 12_000_000,
      paymentTerms: { upfrontPct: 50, remainderDueWeek: 4 },
      nonRefundableAcknowledged: true,
    };

    // Act
    const enrollment = await createEnrollment(enrollmentInput);

    // Assert: Enrollment created
    expect(enrollment.id).toBeDefined();
    expect(enrollment.status).toBe('active');
    expect(enrollment.paymentStatus).toBe('unpaid');

    // Assert: Commission auto-generated
    const { data: commission } = await supabase
      .from('commissions')
      .select()
      .eq('enrollment_id', enrollment.id)
      .single();

    expect(commission.earned_amount).toBe(1_200_000); // 12M * 10%
    expect(commission.status).toBe('pending'); // Not yet paid
    expect(commission.paid_amount).toBe(0);
  });

  it('should reject enrollment if student has duplicate active enrollment in same class', async () => {
    // Arrange: Create first enrollment
    const enrollment1 = await createEnrollment({
      studentId: testData.student.id,
      classId: testData.class.id,
      tuition: 12_000_000,
      paymentTerms: { upfrontPct: 50, remainderDueWeek: 4 },
      nonRefundableAcknowledged: true,
    });

    // Act & Assert: Second enrollment should fail
    await expect(
      createEnrollment({
        studentId: testData.student.id,
        classId: testData.class.id,
        tuition: 12_000_000,
        paymentTerms: { upfrontPct: 50, remainderDueWeek: 4 },
        nonRefundableAcknowledged: true,
      })
    ).rejects.toThrow(/duplicate|already enrolled/i);
  });
});
```

#### **Payment Recording & Commission Unlock**

**Test: Commission unlocks when enrollment becomes fully paid**

```typescript
// __tests__/integration/payment-commission-unlock.test.ts
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { createEnrollment } from '@/app/actions/enrollment';
import { recordPayment } from '@/app/actions/payment';
import { setupTestData, teardownTestData } from './setup';

describe('Integration: Payment Recording & Commission Unlock', () => {
  let testData: any;
  let enrollment: any;

  beforeAll(async () => {
    testData = await setupTestData();
    enrollment = await createEnrollment({
      studentId: testData.student.id,
      classId: testData.class.id,
      tuition: 12_000_000,
      paymentTerms: { upfrontPct: 50, remainderDueWeek: 4 },
      nonRefundableAcknowledged: true,
    });
  });

  afterEach(async () => {
    await teardownTestData(testData.createdIds);
  });

  it('should unlock commission when enrollment becomes fully paid', async () => {
    // Arrange: Enrollment starts unpaid
    expect(enrollment.paymentStatus).toBe('unpaid');

    // Act: Record first payment (50% = 6M)
    await recordPayment({
      enrollmentId: enrollment.id,
      amount: 6_000_000,
      paymentMethod: 'bank_transfer',
    });

    // Assert: Payment status = partial, commission still pending
    let updatedEnrollment = await getEnrollment(enrollment.id);
    expect(updatedEnrollment.paymentStatus).toBe('partial');

    let commission = await getCommission(enrollment.id);
    expect(commission.status).toBe('pending');

    // Act: Record second payment (50% = 6M)
    await recordPayment({
      enrollmentId: enrollment.id,
      amount: 6_000_000,
      paymentMethod: 'bank_transfer',
    });

    // Assert: Payment status = fully_paid, commission unlocked to paid
    updatedEnrollment = await getEnrollment(enrollment.id);
    expect(updatedEnrollment.paymentStatus).toBe('fully_paid');

    commission = await getCommission(enrollment.id);
    expect(commission.status).toBe('paid');
    expect(commission.paid_amount).toBe(1_200_000); // Earned amount
  });

  it('should reject payment exceeding outstanding balance', async () => {
    // Act & Assert: Try to overpay
    await expect(
      recordPayment({
        enrollmentId: enrollment.id,
        amount: 13_000_000, // > tuition
        paymentMethod: 'bank_transfer',
      })
    ).rejects.toThrow(/exceeds outstanding|overpay/i);
  });
});

async function getEnrollment(id: string) {
  const { data } = await supabase
    .from('enrollments')
    .select()
    .eq('id', id)
    .single();
  return data;
}

async function getCommission(enrollmentId: string) {
  const { data } = await supabase
    .from('commissions')
    .select()
    .eq('enrollment_id', enrollmentId)
    .single();
  return data;
}
```

#### **RLS Policy Verification**

**Test: Branch managers only see data from their own branch**

```typescript
// __tests__/integration/rls-branch-isolation.test.ts
import { describe, it, expect, beforeAll } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { setupTestData } from './setup';

describe('Integration: RLS Branch Isolation', () => {
  let testData: any;
  let branchManagerClient: ReturnType<typeof createClient>;

  beforeAll(async () => {
    testData = await setupTestData();

    // Create Supabase client as branch manager (using their JWT)
    branchManagerClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_TEST_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_TEST_ANON_KEY!,
      { auth: { persistSession: false } } // Stateless
    );

    // Sign in as branch manager
    await branchManagerClient.auth.signInWithPassword({
      email: testData.branchManager.email,
      password: testData.branchManagerPassword,
    });
  });

  it('should only return enrollments from branch manager\'s branch', async () => {
    // Create enrollments in two branches
    const enrollment1 = await createEnrollmentInBranch(
      testData.branch1.id,
      testData.student1.id
    );
    const enrollment2 = await createEnrollmentInBranch(
      testData.branch2.id,
      testData.student2.id
    );

    // Act: Query as branch manager of branch1
    const { data: enrollments } = await branchManagerClient
      .from('enrollments')
      .select('id, branch_id')
      .eq('branch_id', testData.branch1.id);

    // Assert: Only branch1 enrollment is returned
    expect(enrollments).toHaveLength(1);
    expect(enrollments[0].id).toBe(enrollment1.id);
    expect(enrollments[0].branch_id).toBe(testData.branch1.id);

    // Assert: enrollment2 is not accessible (RLS filters it out)
    const { data: allEnrollments } = await branchManagerClient
      .from('enrollments')
      .select('id, branch_id');

    const enrollment2InResults = allEnrollments?.find(e => e.id === enrollment2.id);
    expect(enrollment2InResults).toBeUndefined();
  });

  it('should prevent branch manager from updating enrollment in other branch', async () => {
    // Create enrollment in branch2
    const enrollment = await createEnrollmentInBranch(
      testData.branch2.id,
      testData.student2.id
    );

    // Act: Try to update as branch manager of branch1
    const { error } = await branchManagerClient
      .from('enrollments')
      .update({ status: 'dropped' })
      .eq('id', enrollment.id);

    // Assert: RLS policy denies update (no rows affected)
    expect(error).toBeDefined();
    expect(error?.message).toContain('not allowed|denied|forbidden');
  });
});
```

#### **Attendance Locking**

**Test: Attendance records are locked after session date passes**

```typescript
// __tests__/integration/attendance-locking.test.ts
import { describe, it, expect, beforeAll } from 'vitest';
import { recordAttendance } from '@/app/actions/attendance';
import { setupTestData } from './setup';

describe('Integration: Attendance Locking', () => {
  let testData: any;

  beforeAll(async () => {
    testData = await setupTestData();
  });

  it('should allow attendance update on session day', async () => {
    // Arrange: Session date = today
    const sessionToday = await createClassSession(testData.class.id, new Date());

    // Act: Record attendance
    const attendance = await recordAttendance({
      enrollmentId: testData.enrollment.id,
      classId: testData.class.id,
      sessionId: sessionToday.id,
      status: 'present',
      feedbackScore: 8,
      feedbackComment: 'Great participation',
    });

    // Assert: Attendance recorded, locked = false
    expect(attendance.id).toBeDefined();
    expect(attendance.locked).toBe(false);
  });

  it('should lock attendance record after session date passes', async () => {
    // Arrange: Session date = yesterday
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const sessionYesterday = await createClassSession(testData.class.id, yesterday);

    const attendance = await recordAttendance({
      enrollmentId: testData.enrollment.id,
      classId: testData.class.id,
      sessionId: sessionYesterday.id,
      status: 'present',
    });

    // Act: Try to update attendance (should fail)
    const { error } = await supabase
      .from('attendance')
      .update({ feedbackScore: 9 })
      .eq('id', attendance.id);

    // Assert: Trigger prevents update (locked = true)
    expect(error).toBeDefined();
    expect(error?.message).toContain('immutable|locked|cannot modify');
  });
});
```

#### **Make-up Request & Credit Deduction**

**Test: Credit is deducted when make-up session is used**

```typescript
// __tests__/integration/makeup-credit-deduction.test.ts
import { describe, it, expect, beforeAll } from 'vitest';
import { approveMakeupRequest } from '@/app/actions/makeup';
import { setupTestData } from './setup';

describe('Integration: Make-up & Credit Deduction', () => {
  let testData: any;

  beforeAll(async () => {
    testData = await setupTestData();
  });

  it('should deduct 1 credit when make-up request is used', async () => {
    // Arrange: Create enrollment and record absence
    const enrollment = await testData.createEnrollment();
    const absenceSession = await testData.recordAbsence(enrollment.id);

    // Verify: Credit added on absence
    let creditBalance = await getStudentCreditBalance(enrollment.student_id);
    expect(creditBalance).toBe(1); // 1 credit from absence

    // Act: Create and approve make-up request
    const makeupRequest = await createMakeupRequest({
      enrollmentId: enrollment.id,
      absenceSessionId: absenceSession.id,
      requestedSlotId: testData.futureSession.id,
    });

    await approveMakeupRequest(makeupRequest.id);

    // Act: Mark make-up as used (student attends)
    await recordAttendance({
      enrollmentId: enrollment.id,
      classId: testData.class.id,
      sessionId: testData.futureSession.id,
      status: 'present',
    });

    // Assert: Credit deducted
    creditBalance = await getStudentCreditBalance(enrollment.student_id);
    expect(creditBalance).toBe(0); // Credit consumed
  });

  it('should reject make-up request if student has no credits', async () => {
    // Arrange: Enrollment with 0 credits
    const enrollment = await testData.createEnrollment();

    // Act: Try to request make-up without credits
    const { error } = await makeupService.createMakeupRequest({
      enrollmentId: enrollment.id,
      requestedSlotId: testData.futureSession.id,
    });

    // Assert: Rejected
    expect(error).toBeDefined();
    expect(error?.message).toContain('no.*credit|insufficient credit');
  });
});
```

### 4.4 Integration Test Coverage Matrix

| Server Action | Happy Path | Failure Case 1 | Failure Case 2 |
|---------------|-----------|-----------------|-----------------|
| `createEnrollment` | ✓ Create with auto-commission | ✓ Duplicate enrollment | ✓ Invalid student |
| `recordPayment` | ✓ Payment + status update | ✓ Overpayment | ✓ Invalid amount |
| `recordAttendance` | ✓ Present + feedback | ✓ Locked (past session) | ✓ Invalid enrollment |
| `createMakeupRequest` | ✓ Request + credit check | ✓ Insufficient credits | ✓ Invalid slot |
| `approveMakeupRequest` | ✓ Approve + add to roster | ✓ Slot full | ✓ No credits |
| `requestLeave` | ✓ Request + substitute check | ✓ No substitute available | ✓ Conflicting classes |
| `approveLeave` | ✓ Approve + update calendar | ✓ Insufficient substitute | ✓ Already approved |

**Total Integration Test Target: All Server Actions have >=1 happy path + >=1 failure test**

---

## 5. End-to-End Tests (Playwright)

### 5.1 Purpose & Scope

E2E tests execute complete user workflows in a browser, verifying that the UI, business logic, and database work together correctly. Tests run against a local dev server with seeded test data.

**Scope:**
- Critical multi-role workflows
- P1 user stories (must-have for launch)
- Cross-team interactions (e.g., enrollment → payment → commission view)
- Error states and user feedback

**Out of Scope:**
- Component-level UI tests (styling, animations)
- Performance testing (load testing)
- Mobile-specific UI (V2+)

### 5.2 Test Environment Setup

**1. Local Dev Server with Seeded Data**

```bash
# Terminal 1: Start Supabase local
supabase start

# Terminal 2: Start Next.js dev server
npm run dev

# Terminal 3: Run Playwright tests
npm run test:e2e
```

**2. Test Database Seeding**

```typescript
// e2e/fixtures/setup-db.ts
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  'http://localhost:54321', // Local Supabase
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' // Local anon key
);

export async function seedTestDatabase() {
  // Create test chain & branch
  const chain = await supabase
    .from('chains')
    .insert({ name: 'Test Chain E2E', owner_id: 'test-owner' })
    .select()
    .single();

  const branch = await supabase
    .from('branches')
    .insert({
      chain_id: chain.data.id,
      name: 'E2E Test Branch',
      status: 'active',
    })
    .select()
    .single();

  // Create test users (all 7 roles)
  const users = {};
  for (const role of ['chain_owner', 'branch_manager', 'sales_consultant', 'teacher', 'accountant', 'parent', 'student']) {
    const user = await supabase.auth.admin.createUser({
      email: `${role}@e2e-test.vn`,
      password: 'TestPassword123!',
    });
    users[role] = user;
  }

  // Create test students
  const student1 = await supabase
    .from('students')
    .insert({
      chain_id: chain.data.id,
      branch_id: branch.data.id,
      first_name: 'Test',
      last_name: 'Student1',
      parent_id: users.parent.user.id,
    })
    .select()
    .single();

  // Create test class
  const class1 = await supabase
    .from('classes')
    .insert({
      chain_id: chain.data.id,
      branch_id: branch.data.id,
      name: 'Group English A1',
      teacher_id: users.teacher.user.id,
      curriculum_type: 'group',
      tuition_per_student: 12_000_000,
      capacity: 20,
      start_date: new Date().toISOString().split('T')[0],
      end_date: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    })
    .select()
    .single();

  return {
    chain: chain.data,
    branch: branch.data,
    users,
    student1: student1.data,
    class1: class1.data,
  };
}
```

**3. Playwright Config**

```typescript
// playwright.config.ts
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false, // Sequential for test data isolation
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    // { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    // { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
```

### 5.3 Critical E2E Scenarios

#### **Scenario 1: Enrollment → Payment → Commission (Sales Consultant + Accountant)**

```typescript
// e2e/enrollment-payment-commission.spec.ts
import { test, expect } from '@playwright/test';
import { seedTestDatabase } from './fixtures/setup-db';

test.describe('E2E: Enrollment → Payment → Commission Flow', () => {
  let testData: any;

  test.beforeAll(async () => {
    testData = await seedTestDatabase();
  });

  test('should show commission as pending after enrollment, then paid after full payment', async ({ page }) => {
    // Preconditions
    // - Sales consultant account exists
    // - Student and class exist
    // - All test data seeded

    // Step 1: Log in as Sales Consultant
    await page.goto('/login');
    await page.fill('input[type="email"]', 'sales_consultant@e2e-test.vn');
    await page.click('button:has-text("Send OTP")');

    // Mock OTP verification (or use test OTP if configured)
    await page.fill('input[name="otp"]', '000000'); // Test OTP
    await page.click('button:has-text("Verify")');

    // Step 2: Navigate to create enrollment
    await page.goto('/sales-consultant/enrollments/new');
    expect(page.locator('h1:has-text("New Enrollment")')).toBeVisible();

    // Step 3: Fill enrollment form
    await page.fill('input[name="studentName"]', testData.student1.first_name);
    await page.fill('input[name="classId"]', testData.class1.id); // Autocomplete or select
    await page.fill('input[name="tuition"]', '12000000');
    await page.selectOption('select[name="paymentTerms"]', '50_50'); // 50% upfront, 50% by week 4

    // Step 4: Submit enrollment
    await page.click('button:has-text("Create Enrollment")');

    // Assertion: Enrollment created
    expect(page.locator('text=Enrollment created successfully')).toBeVisible();

    // Step 5: Navigate to commission tracker
    await page.goto('/sales-consultant/commissions');

    // Assertion: Commission shows as "Pending" (awaiting full payment)
    const commissionRow = page.locator('table tbody tr', { has: page.locator('text=Test Student1') });
    await expect(commissionRow.locator('text=Pending')).toBeVisible();
    await expect(commissionRow.locator('text=1,200,000 VND')).toBeVisible(); // 12M * 10%

    // Step 6: Log out and log in as Accountant
    await page.click('[data-testid="logout-button"]');
    await page.goto('/login');
    await page.fill('input[type="email"]', 'accountant@e2e-test.vn');
    await page.click('button:has-text("Send OTP")');
    await page.fill('input[name="otp"]', '000000');
    await page.click('button:has-text("Verify")');

    // Step 7: Record payment (50% = 6M)
    await page.goto('/accountant/revenue');
    await page.click('button:has-text("Record Payment")');
    await page.fill('input[name="enrollmentId"]', testData.enrollment.id);
    await page.fill('input[name="amount"]', '6000000');
    await page.click('button:has-text("Record")');

    // Assertion: Payment recorded, enrollment status = partial
    expect(page.locator('text=Payment recorded')).toBeVisible();

    // Step 8: Record final payment (50% = 6M)
    await page.click('button:has-text("Record Payment")');
    await page.fill('input[name="enrollmentId"]', testData.enrollment.id);
    await page.fill('input[name="amount"]', '6000000');
    await page.click('button:has-text("Record")');

    // Step 9: Log back in as Sales Consultant and verify commission = paid
    await page.click('[data-testid="logout-button"]');
    await page.goto('/login');
    await page.fill('input[type="email"]', 'sales_consultant@e2e-test.vn');
    await page.click('button:has-text("Send OTP")');
    await page.fill('input[name="otp"]', '000000');
    await page.click('button:has-text("Verify")');

    await page.goto('/sales-consultant/commissions');

    // Assertion: Commission status changed from Pending to Paid
    const commissionRowAfterPayment = page.locator('table tbody tr', { has: page.locator('text=Test Student1') });
    await expect(commissionRowAfterPayment.locator('text=Paid')).toBeVisible();
  });
});
```

#### **Scenario 2: Teacher Leave Approval Workflow**

```typescript
// e2e/teacher-leave-approval.spec.ts
import { test, expect } from '@playwright/test';
import { seedTestDatabase } from './fixtures/setup-db';

test.describe('E2E: Teacher Leave Approval Workflow', () => {
  let testData: any;

  test.beforeAll(async () => {
    testData = await seedTestDatabase();
  });

  test('should submit leave request and get approval from branch manager', async ({ page }) => {
    // Preconditions
    // - Teacher has assigned classes
    // - Branch manager exists
    // - No conflicting leave requests

    // Step 1: Log in as Teacher
    await page.goto('/login');
    await page.fill('input[type="email"]', 'teacher@e2e-test.vn');
    await page.click('button:has-text("Send OTP")');
    await page.fill('input[name="otp"]', '000000');
    await page.click('button:has-text("Verify")');

    // Step 2: Navigate to leave request form
    await page.goto('/teacher/leave-request');
    expect(page.locator('h1:has-text("Request Leave")')).toBeVisible();

    // Step 3: Fill leave request
    const today = new Date();
    const leaveStart = new Date(today);
    leaveStart.setDate(leaveStart.getDate() + 7); // Start 7 days from now
    const leaveEnd = new Date(leaveStart);
    leaveEnd.setDate(leaveEnd.getDate() + 3); // 4 days total

    await page.fill('input[name="fromDate"]', leaveStart.toISOString().split('T')[0]);
    await page.fill('input[name="toDate"]', leaveEnd.toISOString().split('T')[0]);
    await page.fill('textarea[name="reason"]', 'Vacation');

    // Step 4: Select substitute teacher (via autocomplete or dropdown)
    await page.click('input[name="substituteTeacher"]');
    await page.click('text=Another Teacher'); // Assume another teacher is available

    // Step 5: Submit request
    await page.click('button:has-text("Submit Request")');

    // Assertion: Request submitted
    expect(page.locator('text=Leave request submitted')).toBeVisible();

    // Step 6: Log out and log in as Branch Manager
    await page.click('[data-testid="logout-button"]');
    await page.goto('/login');
    await page.fill('input[type="email"]', 'branch_manager@e2e-test.vn');
    await page.click('button:has-text("Send OTP")');
    await page.fill('input[name="otp"]', '000000');
    await page.click('button:has-text("Verify")');

    // Step 7: Navigate to leave approval queue
    await page.goto('/branch-manager/leave-approvals');
    expect(page.locator('h1:has-text("Leave Requests")')).toBeVisible();

    // Step 8: Find teacher's request and approve
    const leaveRow = page.locator('table tbody tr', { has: page.locator('text=Teacher') });
    await leaveRow.locator('button:has-text("Approve")').click();

    // Step 9: Verify approval
    const approvalDialog = page.locator('[role="dialog"]');
    await expect(approvalDialog.locator('text=Approve leave request')).toBeVisible();
    await approvalDialog.locator('button:has-text("Confirm")').click();

    // Assertion: Request approved
    expect(page.locator('text=Leave approved')).toBeVisible();

    // Step 10: Log back in as Teacher and verify status
    await page.click('[data-testid="logout-button"]');
    await page.goto('/login');
    await page.fill('input[type="email"]', 'teacher@e2e-test.vn');
    await page.click('button:has-text("Send OTP")');
    await page.fill('input[name="otp"]', '000000');
    await page.click('button:has-text("Verify")');

    await page.goto('/teacher/leave-requests');

    // Assertion: Request status = Approved
    const approvedRow = page.locator('table tbody tr', { has: page.locator('text=Vacation') });
    await expect(approvedRow.locator('text=Approved')).toBeVisible();
  });
});
```

#### **Scenario 3: Make-up Credit Request & Deduction**

```typescript
// e2e/makeup-credit-flow.spec.ts
import { test, expect } from '@playwright/test';
import { seedTestDatabase } from './fixtures/setup-db';

test.describe('E2E: Make-up Credit Request & Deduction', () => {
  let testData: any;

  test.beforeAll(async () => {
    testData = await seedTestDatabase();
  });

  test('should request make-up, get approval, attend, and deduct credit', async ({ page }) => {
    // Preconditions
    // - Student has 1+ credits (from enrollment or absence)
    // - Future session available
    // - Branch manager can approve

    // Step 1: Log in as Teacher and mark student absent
    await page.goto('/login');
    await page.fill('input[type="email"]', 'teacher@e2e-test.vn');
    await page.click('button:has-text("Send OTP")');
    await page.fill('input[name="otp"]', '000000');
    await page.click('button:has-text("Verify")');

    await page.goto('/teacher/classes/schedule');
    // Find a class and mark attendance
    await page.click('button[data-testid="take-attendance"]');
    const attendanceDialog = page.locator('[role="dialog"]');
    const studentRow = attendanceDialog.locator('table tbody tr', { has: page.locator('text=Test Student1') });
    await studentRow.locator('input[value="absent"]').click(); // Mark absent
    await attendanceDialog.locator('button:has-text("Save")').click();

    // Assertion: Attendance recorded, credit added
    expect(page.locator('text=Attendance saved')).toBeVisible();

    // Step 2: Log out and log in as Parent
    await page.click('[data-testid="logout-button"]');
    await page.goto('/login');
    await page.fill('input[type="email"]', 'parent@e2e-test.vn');
    await page.click('button:has-text("Send OTP")');
    await page.fill('input[name="otp"]', '000000');
    await page.click('button:has-text("Verify")');

    // Step 3: Navigate to child's progress and request make-up
    await page.goto('/parent/child/progress');
    expect(page.locator('text=Test Student1')).toBeVisible();
    expect(page.locator('text=Credit Balance: 1')).toBeVisible();

    await page.click('button:has-text("Request Make-up")');

    // Step 4: Fill make-up request form
    const makeupDialog = page.locator('[role="dialog"]');
    await makeupDialog.locator('input[name="requestedDate"]').click();
    // Select a future date/time from calendar
    await page.click('text=Select available slot');
    // Assume a future session is shown
    await page.click('button:has-text("Request")');

    // Assertion: Request submitted
    expect(page.locator('text=Make-up requested')).toBeVisible();

    // Step 5: Log out and log in as Branch Manager
    await page.click('[data-testid="logout-button"]');
    await page.goto('/login');
    await page.fill('input[type="email"]', 'branch_manager@e2e-test.vn');
    await page.click('button:has-text("Send OTP")');
    await page.fill('input[name="otp"]', '000000');
    await page.click('button:has-text("Verify")');

    // Step 6: Navigate to make-up requests and approve
    await page.goto('/branch-manager/makeup-requests');
    const makeupRow = page.locator('table tbody tr', { has: page.locator('text=Test Student1') });
    await makeupRow.locator('button:has-text("Approve")').click();

    // Assertion: Approved
    expect(page.locator('text=Make-up approved')).toBeVisible();

    // Step 7: Student attends make-up session (Teacher records attendance)
    // Log in as teacher, find make-up session, mark present
    await page.click('[data-testid="logout-button"]');
    await page.goto('/login');
    await page.fill('input[type="email"]', 'teacher@e2e-test.vn');
    await page.click('button:has-text("Send OTP")');
    await page.fill('input[name="otp"]', '000000');
    await page.click('button:has-text("Verify")');

    await page.goto('/teacher/classes/schedule');
    // Find make-up session and mark student present
    await page.click('button[data-testid="take-attendance"]');
    const attendanceDialog2 = page.locator('[role="dialog"]');
    const studentRow2 = attendanceDialog2.locator('table tbody tr', { has: page.locator('text=Test Student1') });
    await studentRow2.locator('input[value="present"]').click();
    await attendanceDialog2.locator('button:has-text("Save")').click();

    // Step 8: Verify credit deducted (Parent view)
    await page.click('[data-testid="logout-button"]');
    await page.goto('/login');
    await page.fill('input[type="email"]', 'parent@e2e-test.vn');
    await page.click('button:has-text("Send OTP")');
    await page.fill('input[name="otp"]', '000000');
    await page.click('button:has-text("Verify")');

    await page.goto('/parent/child/progress');

    // Assertion: Credit balance = 0 (used for make-up)
    await expect(page.locator('text=Credit Balance: 0')).toBeVisible();
  });
});
```

#### **Scenario 4: Parent Portal Accuracy**

```typescript
// e2e/parent-portal-accuracy.spec.ts
import { test, expect } from '@playwright/test';
import { seedTestDatabase } from './fixtures/setup-db';

test.describe('E2E: Parent Portal Accuracy', () => {
  let testData: any;

  test.beforeAll(async () => {
    testData = await seedTestDatabase();
  });

  test('should show accurate child attendance, scores, balance, and schedule', async ({ page }) => {
    // Preconditions
    // - Student enrolled in class
    // - Attendance recorded (present/absent/excused)
    // - Feedback scores entered
    // - Payments recorded

    // Step 1: Log in as Parent
    await page.goto('/login');
    await page.fill('input[type="email"]', 'parent@e2e-test.vn');
    await page.click('button:has-text("Send OTP")');
    await page.fill('input[name="otp"]', '000000');
    await page.click('button:has-text("Verify")');

    // Step 2: Navigate to child's progress
    await page.goto('/parent/child/progress');
    expect(page.locator('h1:has-text("Test Student1")')).toBeVisible();

    // Step 3: Verify attendance section
    const attendanceSection = page.locator('section:has-text("Attendance")');
    await expect(attendanceSection.locator('text=2 / 5 sessions')).toBeVisible(); // Example: 2 present out of 5
    await expect(attendanceSection.locator('text=40%')).toBeVisible(); // Attendance %

    // Step 4: Verify scores section
    const scoresSection = page.locator('section:has-text("Recent Scores")');
    await expect(scoresSection.locator('text=8 / 10')).toBeVisible(); // Most recent score
    await expect(scoresSection.locator('text=Great participation')).toBeVisible(); // Teacher feedback

    // Step 5: Verify tuition balance
    const balanceSection = page.locator('section:has-text("Tuition Balance")');
    await expect(balanceSection.locator('text=Unpaid: 6,000,000 VND')).toBeVisible(); // Outstanding
    await expect(balanceSection.locator('text=Non-Refundable Terms')).toBeVisible(); // Notice

    // Step 6: Verify schedule
    const scheduleSection = page.locator('section:has-text("Schedule")');
    const nextSession = scheduleSection.locator('li:first-child');
    await expect(nextSession.locator('text=Mon')).toBeVisible(); // Day
    await expect(nextSession.locator('text=19:00')).toBeVisible(); // Time

    // Step 7: Verify payment link
    await page.click('button:has-text("Pay Now")');
    const paymentModal = page.locator('[role="dialog"]');
    await expect(paymentModal.locator('text=6,000,000 VND')).toBeVisible();
    await expect(paymentModal.locator('button:has-text("Pay via Momo")')).toBeVisible();
  });
});
```

#### **Scenario 5: Multi-Role Auth Routing**

```typescript
// e2e/multi-role-auth-routing.spec.ts
import { test, expect } from '@playwright/test';
import { seedTestDatabase } from './fixtures/setup-db';

test.describe('E2E: Multi-Role Auth Routing', () => {
  let testData: any;

  test.beforeAll(async () => {
    testData = await seedTestDatabase();
  });

  test('should route each role to correct dashboard after login', async ({ page }) => {
    const roles = [
      { email: 'chain_owner@e2e-test.vn', dashboard: '/chain-owner/dashboard' },
      { email: 'branch_manager@e2e-test.vn', dashboard: '/branch-manager/dashboard' },
      { email: 'sales_consultant@e2e-test.vn', dashboard: '/sales-consultant/leads' },
      { email: 'teacher@e2e-test.vn', dashboard: '/teacher/schedule' },
      { email: 'accountant@e2e-test.vn', dashboard: '/accountant/revenue' },
      { email: 'parent@e2e-test.vn', dashboard: '/parent/child/progress' },
      { email: 'student@e2e-test.vn', dashboard: '/student/progress' },
    ];

    for (const { email, dashboard } of roles) {
      // Step: Log in
      await page.goto('/login');
      await page.fill('input[type="email"]', email);
      await page.click('button:has-text("Send OTP")');
      await page.fill('input[name="otp"]', '000000');
      await page.click('button:has-text("Verify")');

      // Assertion: Redirected to correct dashboard
      await page.waitForURL(dashboard);
      expect(page.url()).toContain(dashboard);

      // Step: Log out for next iteration
      await page.click('[data-testid="logout-button"]');
    }
  });
});
```

### 5.4 E2E Test Coverage Matrix

| P1 User Story | Scenario | Test File | Status |
|---|---|---|---|
| US-CO.1 | View consolidated revenue | chain-owner-revenue.spec.ts | Not yet |
| US-CO.2 | Configure commission rates | commission-rules.spec.ts | Not yet |
| US-BM.1 | Class schedule & assignment | schedule-board.spec.ts | Not yet |
| US-BM.2 | Make-up request approval | makeup-credit-flow.spec.ts | ✓ |
| US-SC.1 | Lead pipeline tracking | sales-pipeline.spec.ts | Not yet |
| US-SC.2 | Commission tracking | enrollment-payment-commission.spec.ts | ✓ |
| US-T.1 | Record attendance & feedback | teacher-attendance.spec.ts | Not yet |
| US-T.2 | Request leave with substitute | teacher-leave-approval.spec.ts | ✓ |
| US-ACC.1 | Record revenue transactions | accountant-revenue.spec.ts | Not yet |
| US-ACC.2 | Export to Misa CSV | misa-export.spec.ts | Not yet |
| US-P.1 | View child progress & balance | parent-portal-accuracy.spec.ts | ✓ |
| US-S.1 | View own progress | student-progress.spec.ts | Not yet |

---

## 6. Test Data Management

### 6.1 Seeding Strategy

**Fixture-based setup:**
- Each test suite has a `beforeAll` hook that seeds fresh data
- Data is isolated per test (no cross-contamination)
- Cleanup in `afterEach` or automatic via transaction rollback

**Test data factories:**
```typescript
// __tests__/factories.ts
export async function createTestChain(overrides?: Partial<Chain>) {
  return await supabase
    .from('chains')
    .insert({
      name: 'Test Chain ' + Date.now(),
      owner_id: 'test-owner-uuid',
      ...overrides,
    })
    .select()
    .single();
}

export async function createTestBranch(chainId: string, overrides?: Partial<Branch>) {
  return await supabase
    .from('branches')
    .insert({
      chain_id: chainId,
      name: 'Test Branch ' + Date.now(),
      status: 'active',
      ...overrides,
    })
    .select()
    .single();
}

export async function createTestStudent(
  chainId: string,
  branchId: string,
  parentId?: string
) {
  return await supabase
    .from('students')
    .insert({
      chain_id: chainId,
      branch_id: branchId,
      first_name: 'Test',
      last_name: 'Student',
      parent_id: parentId || null,
    })
    .select()
    .single();
}
```

### 6.2 Test Isolation

**Transaction-based isolation (Unit + Integration):**
```typescript
beforeEach(async () => {
  await supabase.rpc('begin_test_transaction');
});

afterEach(async () => {
  await supabase.rpc('rollback_test_transaction');
});
```

**Database reset (E2E):**
```typescript
beforeAll(async () => {
  // Delete all test data (marked with test_run_id)
  await supabase
    .from('enrollments')
    .delete()
    .eq('test_run_id', TEST_RUN_ID);
  // ... etc
});
```

---

## 7. CI/CD Test Pipeline

### 7.1 When Each Tier Runs

```
Push to main
    ↓
┌─────────────────────────┐
│ 1. LINT & BUILD         │
│ ├─ eslint               │
│ ├─ prettier check       │
│ └─ next build           │
└────────┬────────────────┘
         ↓
┌─────────────────────────┐
│ 2. UNIT TESTS           │
│ ├─ npm run test         │
│ └─ 5 min (fast)         │
└────────┬────────────────┘
         ↓
┌─────────────────────────┐
│ 3. INTEGRATION TESTS    │
│ ├─ npm run test:int     │
│ ├─ Real Supabase        │
│ └─ 10 min               │
└────────┬────────────────┘
         ↓
┌─────────────────────────┐
│ 4. E2E TESTS            │
│ ├─ npm run test:e2e     │
│ ├─ Playwright           │
│ └─ 15 min               │
└────────┬────────────────┘
         ↓
┌─────────────────────────┐
│ 5. DEPLOY TO STAGING    │
│ └─ All tests pass       │
└────────┬────────────────┘
         ↓
┌─────────────────────────┐
│ 6. SMOKE TESTS (PROD)   │
│ ├─ Critical paths       │
│ └─ 5 min                │
└─────────────────────────┘
```

### 7.2 GitHub Actions Workflow

```yaml
# .github/workflows/test.yml
name: Test & Deploy

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:15
        env:
          POSTGRES_PASSWORD: postgres
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
      supabase:
        image: supabase/supabase:latest
        ports:
          - 54321:54321

    steps:
      - uses: actions/checkout@v3

      - uses: actions/setup-node@v3
        with:
          node-version: '18'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Lint & Format
        run: npm run lint && npm run format:check

      - name: Build
        run: npm run build

      - name: Unit Tests
        run: npm run test

      - name: Integration Tests
        run: npm run test:integration
        env:
          NEXT_PUBLIC_SUPABASE_TEST_URL: http://localhost:54321
          NEXT_PUBLIC_SUPABASE_TEST_ANON_KEY: ${{ secrets.SUPABASE_TEST_ANON_KEY }}
          SUPABASE_TEST_SERVICE_KEY: ${{ secrets.SUPABASE_TEST_SERVICE_KEY }}

      - name: E2E Tests
        run: npm run test:e2e

      - name: Upload Playwright Report
        uses: actions/upload-artifact@v3
        if: always()
        with:
          name: playwright-report
          path: playwright-report/
          retention-days: 30
```

---

## 8. Running Tests Locally

### 8.1 Unit Tests

```bash
# Run all unit tests
npm run test

# Run in watch mode
npm run test:watch

# Run specific file
npm run test -- commission.test.ts

# Generate coverage report
npm run test:coverage
```

**Expected output:**
```
 ✓ Commission Calculation (6 tests) 12ms
 ✓ Credit Deduction (5 tests) 8ms
 ✓ Payment Status (6 tests) 10ms
 ✓ Claw-Back Eligibility (4 tests) 6ms

Test Files  4 passed (4)
     Tests  21 passed (21)
```

### 8.2 Integration Tests

```bash
# Ensure Supabase is running locally
supabase start

# Run integration tests
npm run test:integration

# Run with Supabase logs
supabase start --debug
npm run test:integration
```

**Expected output:**
```
 ✓ Integration: Enrollment & Commission (2 tests) 800ms
 ✓ Integration: Payment Recording (3 tests) 1200ms
 ✓ Integration: RLS Branch Isolation (2 tests) 600ms
 ✓ Integration: Attendance Locking (2 tests) 500ms

Test Files  4 passed (4)
     Tests  9 passed (9)
```

### 8.3 E2E Tests

```bash
# Start local services in separate terminals
Terminal 1: supabase start
Terminal 2: npm run dev
Terminal 3: npm run test:e2e

# Or run with UI
npm run test:e2e -- --ui

# Run specific test file
npm run test:e2e -- enrollment-payment-commission.spec.ts

# Run in debug mode
npm run test:e2e -- --debug
```

**Expected output:**
```
Running 5 tests using 1 worker
  ✓ enrollment-payment-commission.spec.ts (Enrollment → Payment → Commission Flow) (45s)
  ✓ teacher-leave-approval.spec.ts (Teacher Leave Approval Workflow) (38s)
  ✓ makeup-credit-flow.spec.ts (Make-up Credit Request & Deduction) (42s)
  ✓ parent-portal-accuracy.spec.ts (Parent Portal Accuracy) (35s)
  ✓ multi-role-auth-routing.spec.ts (Multi-Role Auth Routing) (25s)

5 passed (3m 5s)
```

---

## 9. Anti-Patterns & Forbidden Practices

### 9.1 Do NOT Mock Supabase (Integration Tests)

**Forbidden:**
```typescript
// ❌ WRONG: Mocking Supabase in integration tests
import { vi } from 'vitest';

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: vi.fn().mockResolvedValue({ data: [...] }),
  }),
}));
```

**Why:** Mocks hide real RLS policy bugs, trigger behavior, and constraint violations. Real Supabase test project is required.

**Correct:**
```typescript
// ✓ CORRECT: Use real Supabase test environment
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_TEST_URL!,
  process.env.SUPABASE_TEST_SERVICE_KEY!
);
```

### 9.2 Do NOT Use `test.skip` Without Issue Link

**Forbidden:**
```typescript
// ❌ WRONG: No reason for skip
test.skip('should approve make-up request', async () => {
  // ...
});
```

**Required:**
```typescript
// ✓ CORRECT: Link to issue/ADR
// Issue: #42 — Make-up approval RLS policy needs design review
test.skip('should approve make-up request', async () => {
  // ...
});
```

### 9.3 Do NOT Test Implementation Details

**Forbidden:**
```typescript
// ❌ WRONG: Testing internal state
expect(commissionStore.pending).toContain('enrollment-123');
```

**Correct:**
```typescript
// ✓ CORRECT: Test observable behavior
const commission = await getCommission('enrollment-123');
expect(commission.status).toBe('pending');
```

### 9.4 Do NOT Leave `console.log` in Tests

**Forbidden:**
```typescript
// ❌ WRONG: Debug logging left in
it('should calculate commission', () => {
  console.log('Testing commission...');
  const result = calculateCommission(...);
  console.log('Result:', result);
  expect(result).toBe(...);
});
```

**Correct:**
```typescript
// ✓ CORRECT: Use test runner debug or remove
it('should calculate commission', () => {
  const result = calculateCommission(...);
  expect(result).toBe(...);
});
```

---

## 10. Coverage Targets Summary

| Tier | Tool | Coverage Target | What's Tested |
|------|------|-----------------|---------------|
| **Unit** | Vitest | 80% line on business logic | Commission, credits, payment status, Zod schemas |
| **Integration** | Vitest + Supabase | All Server Actions: ≥1 happy + ≥1 failure | RLS, triggers, constraints, state machines |
| **E2E** | Playwright | All P1 user stories | Multi-role workflows, critical paths, error handling |

---

## 11. Debugging Test Failures

### 11.1 Unit Test Failure

```bash
npm run test -- commission.test.ts --reporter=verbose

# If assertion fails, output will show:
# Expected: 1200000
# Received: 0
```

**Check:**
1. Commission rate configuration (should be 0.1 for 10%)
2. Payment status (must be 'fully_paid' to earn commission)
3. Sessions attended (claw-back at < 4)

### 11.2 Integration Test Failure

```bash
npm run test:integration -- payment-commission-unlock.test.ts

# Common errors:
# - "RLS policy violation" → Check JWT claims match expected role
# - "Foreign key constraint" → Verify related records exist
# - "Trigger execution failed" → Check trigger SQL in data model
```

**Debugging:**
```bash
# View Supabase logs
supabase logs -f

# Query test data directly
supabase sql < query.sql
```

### 11.3 E2E Test Failure

```bash
npm run test:e2e -- enrollment-payment-commission.spec.ts --debug

# Playwright inspector opens; step through test, inspect DOM, etc.
```

**Common issues:**
- Selector changed → Update `page.locator()` with new selector
- Wait timeout → Add explicit `await page.waitForTimeout(selector)`
- Auth token expired → Ensure test OTP is valid for duration

---

## 12. Document History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-05-19 | harrynggg | Initial testing strategy for EduFlow V1. |

---

**End of Testing Strategy v1.0**
