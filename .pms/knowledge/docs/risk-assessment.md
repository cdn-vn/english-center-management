# Risk Assessment: EduFlow

**Version:** 1.0  
**Status:** Discovery Phase  
**Last Updated:** 2026-05-19  
**Owner:** harrynggg (Harry)  
**Repository:** [harrynggg/english-center-management](https://github.com/harrynggg/english-center-management)

---

## 1. Executive Summary

EduFlow is a multi-branch English center chain management SaaS handling sensitive financial transactions, educational records, and Vietnamese-specific business rules. This risk assessment identifies and prioritizes 13 key risks that could impact product launch, data integrity, or compliance.

**Key Findings:**
- **Top-5 high-risk items** require immediate mitigation planning before MVP launch
- **Commission claw-back accuracy** is the highest financial risk; automated reconciliation is critical
- **Multi-branch RLS misconfiguration** is the highest data security risk; impacts tenant isolation
- **Tuition non-refundability compliance** is the highest legal risk; must surface clearly in UI
- **Supabase cold-start latency** and **medium-scale concurrency** are operational risks with well-established mitigations

**Residual Risk Level:** MEDIUM (post-mitigation)

---

## 2. Risk Register (Likelihood × Impact Matrix)

| ID | Risk | Likelihood | Impact | Score | Severity | Owner | Mitigation Status |
|----|----|------------|--------|-------|----------|-------|-------------------|
| R01 | VN tuition non-refundability compliance (legal/UI disclosure) | 4 | 5 | **20** | HIGH | Product/Legal | Planned |
| R02 | Commission claw-back calculation accuracy (financial misreconciliation) | 4 | 5 | **20** | HIGH | Backend/Accounting | Planned |
| R03 | Multi-branch RLS misconfiguration (data leak across branches/chains) | 3 | 5 | **15** | MEDIUM | Backend/Security | Planned |
| R04 | Supabase cold-start latency (user experience degradation) | 3 | 3 | **9** | MEDIUM | DevOps/Infra | Planned |
| R05 | Medium-scale concurrency race conditions (payment/credit double-spend) | 3 | 4 | **12** | MEDIUM | Backend/Database | Planned |
| R06 | JWT custom claims misconfiguration (wrong role/branch routing) | 3 | 4 | **12** | MEDIUM | Backend/Auth | Planned |
| R07 | Misa CSV format drift (accountant workflow breaks) | 2 | 3 | **6** | LOW | Backend/Export | Planned |
| R08 | Supabase rate limits / connection pool exhaustion | 2 | 3 | **6** | LOW | DevOps/Infra | Planned |
| R09 | Data integrity during commission state transitions | 2 | 4 | **8** | MEDIUM | Backend/Database | Planned |
| R10 | Tailscale/network dependency for dev access (infrastructure brittleness) | 2 | 2 | **4** | LOW | DevOps/Security | Noted |
| R11 | Student payment status calculation errors (revenue impact) | 3 | 4 | **12** | MEDIUM | Backend/Accounting | Planned |
| R12 | Attendance record tampering / audit trail bypass | 2 | 4 | **8** | MEDIUM | Backend/Security | Planned |
| R13 | Make-up credit balance inconsistency (student disputes) | 2 | 3 | **6** | LOW | Backend/Database | Planned |

---

## 3. Severity Levels Explained

| Severity | Score Range | Definition | Example Impact |
|----------|-------------|-----------|-----------------|
| **HIGH** | 16–25 | Blocks launch; customer data loss; legal liability; revenue impact > 5% | Commission payout errors; data leaks; non-compliance notice |
| **MEDIUM** | 9–15 | Degrades UX; moderate financial impact; recoverable with workaround | Latency spikes; reconciliation delays; rate limit hits |
| **LOW** | 1–8 | Minor UX friction; no revenue impact; easily recoverable | Export format changes; substitute teacher unavailability |

---

## 4. Top-5 High-Risk Items: Detailed Mitigation Plans

### R01: VN Tuition Non-Refundability Compliance (Score: 20, HIGH)

**Risk Description:**

Vietnamese education law and consumer expectations require clear disclosure of tuition terms. If EduFlow does not prominently surface the non-refundable tuition policy, parents may:
- Challenge payment terms after enrollment
- File complaints with local consumer protection agencies
- Demand refunds, leading to chargeback disputes and reputational damage
- Abandon platform due to perceived unfairness

**Likelihood:** 4 (Very likely — Vietnamese consumer law requires explicit consent)  
**Impact:** 5 (Critical — legal liability, brand damage, customer churn)

**Mitigation Plan:**

**1. UI/UX Disclosure (Responsibility: Product/Design)**

- **Enrollment Form (Mandatory Checkpoint)**
  - Display non-refundable acknowledgment before payment terms
  - Example: "Tuition is non-refundable unless student is dropped within 4 sessions by the center. Make-up sessions use available credits only."
  - Require explicit checkbox: "I understand tuition is non-refundable"
  - Prevent form submission until checkbox is checked
  - Log checkbox interaction in audit trail (timestamp, user, IP)

- **Parent Portal (Persistent Visibility)**
  - Display banner on child progress page: "Non-Refundable Tuition Notice"
  - Include in tuition balance section: "Terms: Non-refundable unless dropped within 4 sessions"
  - Link to full terms document (PDF, Vietnamese + English)

- **Enrollment Contract (Legal Record)**
  - Pre-fill contract template with non-refundable clause
  - Include payment schedule: e.g., "50% upfront: non-refundable upon enrollment"
  - Add acknowledgment signature line (digital or printable)
  - Store signed contract as PDF in S3 (immutable, linked to enrollment)

**2. Contractual & Legal Safeguards (Responsibility: Legal/Compliance)**

- Consult Vietnamese business law expert to confirm compliance with:
  - Consumer Protection Law (Luật Bảo Vệ Quyền Lợi Người Tiêu Dùng)
  - Education Law (Luật Giáo Dục)
  - Tuition refund regulations (varies by city/province)
  
- Add legal disclaimer in footer: "Terms & Conditions | Privacy Policy | Non-Refundable Tuition Policy"
- Require chain owner to sign "Terms of Service Acceptance" on signup
- Create Vietnamese + English versions of all terms (legal review required)

**3. Audit Trail & Enforcement (Responsibility: Backend)**

- Log every enrollment with non-refundable acknowledgment:
  ```sql
  enrollments.acknowledged_non_refundable = true (required)
  enrollments.acknowledged_at = timestamp (immutable)
  audit_logs: { action: 'enrollment_created', new_data: { acknowledged_non_refundable: true } }
  ```

- Block refund transactions unless approved by chain owner:
  ```typescript
  // Server Action: recordRefund
  export async function recordRefund(enrollmentId: string, reason: string) {
    const enrollment = await supabase
      .from('enrollments')
      .select('acknowledged_non_refundable')
      .eq('id', enrollmentId)
      .single();
    
    if (!enrollment.acknowledged_non_refundable) {
      throw new Error('Cannot refund: non-refundable terms not acknowledged');
    }
    
    // Require chain owner approval
    const approval = await supabase
      .from('refund_approvals')
      .insert({ enrollment_id: enrollmentId, reason, status: 'pending' });
    
    // Only execute refund after approval
  }
  ```

- Create exception report: "Refund Requests" (chain owner dashboard)
  - Tracks all refund requests with reason
  - Approval workflow (pending → approved → executed)
  - Audit trail of who approved, reason, amount, date

**4. Training & Support (Responsibility: Operations)**

- Sales consultant onboarding: "Non-Refundable Terms Training"
  - How to explain terms to parents
  - Which scenarios allow credits (dropped < 4 sessions)
  - How to document acknowledgment

- Parent communication template:
  - Email template for enrollment confirmation
  - Include summary of payment terms + non-refundable policy
  - Include link to full contract (PDF)

**Validation Checklist (Before MVP Launch):**
- [ ] Enrollment form displays non-refundable acknowledgment before payment terms
- [ ] Parent portal displays non-refundable notice on every login/balance view
- [ ] Enrollment contract PDF includes non-refundable clause + signature line
- [ ] Legal review completed (Vietnamese law compliance confirmed)
- [ ] Audit logs capture every enrollment with acknowledged_non_refundable timestamp
- [ ] Refund workflow requires chain owner approval
- [ ] Sales consultant training materials updated

**Residual Risk:** LOW (post-mitigation, assuming UI + legal review completed)

---

### R02: Commission Claw-Back Calculation Accuracy (Score: 20, HIGH)

**Risk Description:**

The claw-back rule is core to EduFlow's financial model: if a student drops within 4 sessions, the sales consultant's earned commission is reversed. Errors in claw-back logic could:
- Underpay sales consultants (morale loss, staff turnover)
- Overpay consultants (cash impact, audit liability)
- Trigger disputes and reconciliation overhead
- Undermine trust in commission fairness

**Example Scenario (Error):**
- Consultant A enrolls student in 12-week class (1.2M commission at 10% of 12M tuition)
- Student attends 3 sessions (< 4 threshold)
- Branch manager marks enrollment: `status = 'dropped'`
- System should claw back 1.2M commission, but due to bug:
  - Claw-back logic counts sessions incorrectly (e.g., only counts attended, not enrolled threshold)
  - Commission remains in "paid" status instead of "clawed_back"
  - Consultant receives 1.2M payment they shouldn't get
  - Accountant reconciliation fails, dispute takes 3+ days to resolve

**Likelihood:** 4 (Very likely — complex state transitions, edge cases, multiple triggers)  
**Impact:** 5 (Critical — financial loss, staff disputes, audit liability)

**Mitigation Plan:**

**1. Data Model & Immutable State (Responsibility: Backend/Database)**

Define claw-back state machine in database:

```sql
-- Commissions table
CREATE TABLE commissions (
  id UUID PRIMARY KEY,
  enrollment_id UUID REFERENCES enrollments(id),
  user_id UUID REFERENCES user_profiles(id), -- sales consultant or teacher
  earned_amount BIGINT,                       -- calculated at enrollment
  paid_amount BIGINT,                         -- set when fully paid
  status ENUM ('pending', 'paid', 'disputed', 'clawed_back'),
  claw_back BOOLEAN DEFAULT false,
  claw_back_reason VARCHAR,                   -- e.g., "Student dropped after 2 sessions"
  claw_back_date TIMESTAMP,
  claw_back_sessions_attended INT,            -- immutable: how many sessions when clawed back
  created_at TIMESTAMP,
  updated_at TIMESTAMP,
  
  -- Immutable audit fields
  _claw_back_triggered_by UUID,               -- user who triggered claw-back (branch manager)
  _claw_back_calculation_method VARCHAR       -- e.g., "count_attendance_records"
);

-- Constants (enum, not magic numbers)
CREATE TYPE commission_status AS ENUM ('pending', 'paid', 'disputed', 'clawed_back');
```

**2. Claw-Back Calculation Logic (Responsibility: Backend)**

Implement as a pure function with explicit contract:

```typescript
// lib/commission.ts

export const MIN_SESSIONS_FOR_COMMISSION = 4; // VN rule

export interface ClawBackInput {
  enrollmentId: string;
  sessionsAttended: number;
  enrolledStatus: 'active' | 'on_leave' | 'dropped' | 'graduated';
}

export interface ClawBackResult {
  shouldClawBack: boolean;
  reason: string;
  sessionsThreshold: number;
}

/**
 * Determine if commission should be clawed back.
 * 
 * Rule: If student drops (enrollment status = 'dropped') AND
 *       sessions_attended < MIN_SESSIONS_FOR_COMMISSION (4),
 *       then claw back commission to 0.
 */
export function calculateClawBack(input: ClawBackInput): ClawBackResult {
  const { enrollmentId, sessionsAttended, enrolledStatus } = input;
  
  // Explicit validation
  if (!enrollmentId) throw new Error('enrollmentId required');
  if (typeof sessionsAttended !== 'number' || sessionsAttended < 0) {
    throw new Error('sessionsAttended must be non-negative number');
  }
  
  // Claw-back rule
  const isDropped = enrolledStatus === 'dropped';
  const isBelowThreshold = sessionsAttended < MIN_SESSIONS_FOR_COMMISSION;
  
  if (isDropped && isBelowThreshold) {
    return {
      shouldClawBack: true,
      reason: `Student dropped after ${sessionsAttended} sessions (< ${MIN_SESSIONS_FOR_COMMISSION} threshold)`,
      sessionsThreshold: MIN_SESSIONS_FOR_COMMISSION,
    };
  }
  
  return {
    shouldClawBack: false,
    reason: isDropped ? 'Student dropped but attended >= 4 sessions' : 'Student status is not dropped',
    sessionsThreshold: MIN_SESSIONS_FOR_COMMISSION,
  };
}
```

**3. Claw-Back Trigger: Atomic Database Transaction (Responsibility: Backend)**

Ensure claw-back is idempotent (can be retried without double-clawing):

```typescript
// actions/commission.ts

export async function executeClawBack(enrollmentId: string, userId: UUID) {
  try {
    logger.info('Executing claw-back', { enrollmentId, userId });
    
    // Step 1: Fetch enrollment + attendance count
    const { data: enrollment, error: fetchError } = await supabase
      .from('enrollments')
      .select('*, commissions(id, status, earned_amount)')
      .eq('id', enrollmentId)
      .single();
    
    if (fetchError) throw fetchError;
    
    if (!enrollment) throw new Error('Enrollment not found');
    
    const commissionRecord = enrollment.commissions[0];
    
    // Step 2: Count sessions attended (immutable after session date)
    const { count: sessionsAttended } = await supabase
      .from('attendance')
      .select('id', { count: 'exact' })
      .eq('enrollment_id', enrollmentId)
      .eq('status', 'present');
    
    logger.info('Session count for claw-back check', { enrollmentId, sessionsAttended });
    
    // Step 3: Calculate if claw-back is needed
    const clawBackResult = calculateClawBack({
      enrollmentId,
      sessionsAttended: sessionsAttended || 0,
      enrolledStatus: enrollment.status,
    });
    
    if (!clawBackResult.shouldClawBack) {
      logger.info('Claw-back not needed', { enrollmentId, reason: clawBackResult.reason });
      return { success: false, reason: clawBackResult.reason };
    }
    
    // Step 4: Idempotency check — don't claw back twice
    if (commissionRecord.claw_back === true) {
      logger.warn('Claw-back already applied', { enrollmentId, commissionId: commissionRecord.id });
      return { success: false, reason: 'Claw-back already applied' };
    }
    
    // Step 5: Atomic update (PostgreSQL transaction)
    const { data: updated, error: updateError } = await supabase
      .from('commissions')
      .update({
        claw_back: true,
        claw_back_reason: clawBackResult.reason,
        claw_back_date: new Date().toISOString(),
        claw_back_sessions_attended: sessionsAttended || 0,
        status: 'clawed_back',
        paid_amount: 0, // Reverse payment
        _claw_back_triggered_by: userId,
        _claw_back_calculation_method: 'count_attendance_records',
        updated_at: new Date().toISOString(),
      })
      .eq('id', commissionRecord.id)
      .select();
    
    if (updateError) throw updateError;
    
    logger.info('Claw-back executed', {
      commissionId: commissionRecord.id,
      enrollmentId,
      earnedAmount: commissionRecord.earned_amount,
      reversedAmount: commissionRecord.earned_amount,
      sessionsAttended,
    });
    
    // Step 6: Notify sales consultant
    await notifySalesConsultant(commissionRecord.user_id, {
      enrollmentId,
      clawBackReason: clawBackResult.reason,
      reversedAmount: commissionRecord.earned_amount,
    });
    
    // Step 7: Log audit trail
    await logAudit('commission_clawed_back', {
      commission_id: commissionRecord.id,
      enrollment_id: enrollmentId,
      sessions_attended: sessionsAttended,
      reason: clawBackResult.reason,
      triggered_by: userId,
    });
    
    return { success: true, reason: clawBackResult.reason };
  } catch (err) {
    logger.error('Claw-back execution failed', { enrollmentId, err });
    throw err;
  }
}
```

**4. Automated Reconciliation (Responsibility: Backend/Batch Job)**

Run nightly reconciliation to catch claw-back errors:

```typescript
// lib/cron/reconcile-commissions.ts

export async function reconcileCommissions() {
  try {
    logger.info('Starting commission reconciliation');
    
    // Find all enrollments with status 'dropped'
    const { data: droppedEnrollments } = await supabase
      .from('enrollments')
      .select('id, status, commissions(id, claw_back, earned_amount)')
      .eq('status', 'dropped');
    
    let discrepancies = 0;
    
    for (const enrollment of droppedEnrollments) {
      const commission = enrollment.commissions[0];
      
      if (!commission) {
        logger.warn('Dropped enrollment has no commission record', { enrollmentId: enrollment.id });
        discrepancies++;
        continue;
      }
      
      // Count actual sessions
      const { count: sessionsAttended } = await supabase
        .from('attendance')
        .select('id', { count: 'exact' })
        .eq('enrollment_id', enrollment.id)
        .eq('status', 'present');
      
      // Check if claw-back is needed
      const clawBackResult = calculateClawBack({
        enrollmentId: enrollment.id,
        sessionsAttended: sessionsAttended || 0,
        enrolledStatus: enrollment.status,
      });
      
      // Discrepancy: should be clawed back but isn't
      if (clawBackResult.shouldClawBack && !commission.claw_back) {
        logger.error('Claw-back discrepancy detected', {
          enrollmentId: enrollment.id,
          commissionId: commission.id,
          sessionsAttended,
          earnedAmount: commission.earned_amount,
          shouldBeClawedBack: true,
        });
        discrepancies++;
        
        // Alert accountant + chain owner
        await alertDiscrepancy({
          type: 'missing_claw_back',
          enrollmentId: enrollment.id,
          commissionId: commission.id,
          sessionsAttended,
          earnedAmount: commission.earned_amount,
        });
      }
    }
    
    logger.info('Commission reconciliation complete', { discrepancies });
    
    if (discrepancies > 0) {
      await notifyChainOwner({
        alert: 'Commission reconciliation discrepancies',
        count: discrepancies,
        action: 'Review Accounting Dashboard → Commission Reconciliation',
      });
    }
  } catch (err) {
    logger.error('Commission reconciliation failed', { err });
    throw err;
  }
}

// Deploy as Supabase Cron Job (runs nightly at 2 AM)
```

**5. Testing & Validation (Responsibility: QA/Testing)**

Unit tests for claw-back calculation:

```typescript
// __tests__/commission.test.ts

import { describe, it, expect } from 'vitest';
import { calculateClawBack, MIN_SESSIONS_FOR_COMMISSION } from '@/lib/commission';

describe('Commission Claw-Back Logic', () => {
  it('should claw back if student dropped after < 4 sessions', () => {
    const result = calculateClawBack({
      enrollmentId: 'enr-123',
      sessionsAttended: 2,
      enrolledStatus: 'dropped',
    });
    
    expect(result.shouldClawBack).toBe(true);
    expect(result.reason).toContain('2 sessions');
  });
  
  it('should NOT claw back if student dropped after >= 4 sessions', () => {
    const result = calculateClawBack({
      enrollmentId: 'enr-123',
      sessionsAttended: 4,
      enrolledStatus: 'dropped',
    });
    
    expect(result.shouldClawBack).toBe(false);
  });
  
  it('should NOT claw back if student is still active', () => {
    const result = calculateClawBack({
      enrollmentId: 'enr-123',
      sessionsAttended: 2,
      enrolledStatus: 'active',
    });
    
    expect(result.shouldClawBack).toBe(false);
  });
  
  it('should NOT claw back if student graduated', () => {
    const result = calculateClawBack({
      enrollmentId: 'enr-123',
      sessionsAttended: 2,
      enrolledStatus: 'graduated',
    });
    
    expect(result.shouldClawBack).toBe(false);
  });
});
```

E2E test for claw-back flow:

```typescript
// e2e/commission-claw-back.spec.ts

import { test, expect } from '@playwright/test';

test('commission claw-back on early dropout', async ({ page }) => {
  // Login as accountant
  await page.goto('http://localhost:3000/login');
  await page.fill('input[type="email"]', 'accountant@example.com');
  await page.click('button:has-text("Sign In")');
  await page.fill('input[name="otp"]', '123456'); // Mock OTP
  await page.click('button:has-text("Verify")');
  
  // Navigate to commission dashboard
  await page.goto('http://localhost:3000/accountant/commissions');
  
  // Find enrollment with early dropout
  await page.fill('input[name="enrollmentSearch"]', 'Tran Van A');
  await page.click('button:has-text("Search")');
  
  // Verify commission shows as "Clawed Back"
  await expect(page.locator('text=Clawed Back')).toBeVisible();
  await expect(page.locator('text=-1200000')).toBeVisible(); // Reversed amount
  
  // Verify reason
  await page.click('[data-testid="commission-detail-link"]');
  await expect(page.locator('text=Student dropped after 2 sessions')).toBeVisible();
});
```

**6. Monitoring & Alerting (Responsibility: DevOps/Observability)**

- Dashboard metric: "Commission Claw-Back Accuracy"
  - Daily reconciliation discrepancies (should be 0)
  - Alert if discrepancies > 0
  
- Accountant workflow: "Commission Reconciliation" report
  - List all clawed-back commissions this month
  - Verification checklist: Enrollment status, sessions attended, reason logged
  - Ability to dispute/revert claw-back with reason (triggers chain owner approval)

**Validation Checklist (Before MVP Launch):**
- [ ] Commissions table has `claw_back`, `claw_back_reason`, `claw_back_date`, `claw_back_sessions_attended` columns
- [ ] Pure function `calculateClawBack()` implemented + unit tested
- [ ] Server Action `executeClawBack()` is idempotent + atomic
- [ ] Attendance count used for claw-back is immutable (locked after session date)
- [ ] Nightly reconciliation job runs + alerts on discrepancies
- [ ] Accountant dashboard shows "Commission Reconciliation" report
- [ ] E2E test covers claw-back flow start-to-finish
- [ ] Sales consultant is notified when commission is clawed back

**Residual Risk:** LOW (post-mitigation, assuming automated reconciliation + alerting in place)

---

### R03: Multi-Branch RLS Misconfiguration (Score: 15, MEDIUM)

**Risk Description:**

EduFlow's security depends on Row Level Security (RLS) policies correctly filtering data by `branch_id`, `chain_id`, and `role`. If RLS is misconfigured:
- A branch manager might see data from another branch
- A teacher might access students they don't teach
- An accountant might see revenue from competitors' branches
- A parent might see other children's attendance records

**Example Scenario (Error):**
- RLS policy for `enrollments` table is:
  ```sql
  CREATE POLICY "branch_manager_enrollments"
    ON enrollments
    FOR SELECT
    USING (branch_id = auth.jwt() ->> 'branch_id');
  ```
- But JWT claims are mismatched: user has `branch_id = 'branch-1'` in JWT, but data has `branch_id = '550e8400-e29b-41d4-a716-446655440000'`
- RLS allows query (should deny)
- Branch Manager sees all enrollments

**Likelihood:** 3 (Possible — JWT claim misconfiguration, RLS policy typos, missing policies)  
**Impact:** 5 (Critical — data breach, privacy violation, regulatory liability)

**Mitigation Plan:**

**1. RLS Audit & Policy Inventory (Responsibility: Backend/Security)**

Create documented list of all RLS policies:

```sql
-- RLS_POLICY_AUDIT.md (checked into repo)

## Enrollments Table RLS Policies

### Policy 1: Branch Manager sees own branch only
CREATE POLICY "enrollments_branch_manager"
  ON enrollments
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role' = 'branch_manager') AND
    (branch_id = auth.jwt() ->> 'branch_id')
  );

### Policy 2: Chain Owner sees all branches in their chain
CREATE POLICY "enrollments_chain_owner"
  ON enrollments
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role' = 'chain_owner') AND
    (chain_id = auth.jwt() ->> 'chain_id')
  );

### Policy 3: Accountant sees all enrollments in their chain
CREATE POLICY "enrollments_accountant"
  ON enrollments
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role' = 'accountant') AND
    (chain_id = auth.jwt() ->> 'chain_id')
  );

### Policy 4: Teacher sees enrollments in classes they teach
CREATE POLICY "enrollments_teacher"
  ON enrollments
  FOR SELECT
  USING (
    class_id IN (
      SELECT id FROM classes
      WHERE teacher_id = auth.uid()
    )
  );

### Policy 5: Parent sees enrollments for their children only
CREATE POLICY "enrollments_parent"
  ON enrollments
  FOR SELECT
  USING (
    student_id IN (
      SELECT id FROM students
      WHERE parent_id = auth.uid()
    )
  );

### Policy 6: Student sees their own enrollments
CREATE POLICY "enrollments_student"
  ON enrollments
  FOR SELECT
  USING (
    student_id = auth.uid()
  );

## Applied to tables:
- enrollments
- students
- classes
- attendance
- payments
- commissions
- expenses
- audit_logs
```

**2. JWT Claims Validation (Responsibility: Backend/Auth)**

Validate JWT claims on every request:

```typescript
// middleware.ts

import { createServerClient } from '@supabase/ssr';
import { NextRequest, NextResponse } from 'next/server';

export async function middleware(request: NextRequest) {
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value;
        },
        set(name: string, value: string, options: any) {
          request.cookies.set(name, value);
        },
        remove(name: string, options: any) {
          request.cookies.delete(name);
        },
      },
    },
  );

  // Verify JWT and extract claims
  const { data: { session }, error } = await supabase.auth.getSession();
  
  if (error || !session) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // Validate JWT claims structure
  const jwt = session.access_token;
  const decoded = decodeJwt(jwt); // JWT decode (don't verify again, Supabase already did)
  
  const requiredClaims = ['role', 'chain_id'];
  const roleSpecificClaims: Record<string, string[]> = {
    branch_manager: ['branch_id'],
    sales: ['branch_id'],
    teacher: ['branch_id'],
    accountant: ['chain_id'],
    parent: [],
    student: [],
    chain_owner: ['chain_id'],
  };

  // Check all required claims
  for (const claim of requiredClaims) {
    if (!decoded[claim]) {
      logger.error('Missing required JWT claim', { claim, role: decoded.role });
      return NextResponse.json({ error: 'Invalid JWT claims' }, { status: 403 });
    }
  }
  
  // Check role-specific claims
  const roleClaims = roleSpecificClaims[decoded.role] || [];
  for (const claim of roleClaims) {
    if (!decoded[claim]) {
      logger.error('Missing role-specific JWT claim', { claim, role: decoded.role });
      return NextResponse.json({ error: 'Invalid JWT claims for role' }, { status: 403 });
    }
  }
  
  // If claims valid, attach to request
  const response = NextResponse.next();
  response.headers.set('x-user-role', decoded.role);
  response.headers.set('x-user-chain-id', decoded.chain_id);
  if (decoded.branch_id) response.headers.set('x-user-branch-id', decoded.branch_id);
  
  return response;
}

function decodeJwt(token: string) {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Invalid JWT format');
  
  const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
  return payload;
}
```

**3. RLS Policy Testing (Responsibility: QA/Backend)**

Test each RLS policy with role-based scenarios:

```typescript
// __tests__/rls-policies.test.ts

import { describe, it, expect, beforeEach } from 'vitest';
import { createClient } from '@supabase/supabase-js';

// Create Supabase clients with different roles
const chainOwnerClient = createSupabaseClientWithRole('chain_owner', { chain_id: 'chain-a' });
const branchManager1Client = createSupabaseClientWithRole('branch_manager', { chain_id: 'chain-a', branch_id: 'branch-1' });
const branchManager2Client = createSupabaseClientWithRole('branch_manager', { chain_id: 'chain-a', branch_id: 'branch-2' });
const accountantClient = createSupabaseClientWithRole('accountant', { chain_id: 'chain-a' });

describe('RLS Policies: Enrollments Table', () => {
  let testData: { enrollmentBranch1: any; enrollmentBranch2: any };
  
  beforeEach(async () => {
    // Create test enrollments in branch-1 and branch-2
    testData = await setupTestEnrollments();
  });

  it('branch_manager@branch-1 should see only their branch enrollments', async () => {
    const { data } = await branchManager1Client
      .from('enrollments')
      .select();
    
    expect(data).toHaveLength(1);
    expect(data[0].id).toBe(testData.enrollmentBranch1.id);
  });
  
  it('branch_manager@branch-1 should NOT see enrollments from branch-2', async () => {
    const { data } = await branchManager1Client
      .from('enrollments')
      .select();
    
    const ids = data.map(e => e.id);
    expect(ids).not.toContain(testData.enrollmentBranch2.id);
  });

  it('chain_owner should see all branches in their chain', async () => {
    const { data } = await chainOwnerClient
      .from('enrollments')
      .select();
    
    expect(data.length).toBeGreaterThanOrEqual(2);
    const ids = data.map(e => e.id);
    expect(ids).toContain(testData.enrollmentBranch1.id);
    expect(ids).toContain(testData.enrollmentBranch2.id);
  });

  it('accountant should see all enrollments in their chain', async () => {
    const { data } = await accountantClient
      .from('enrollments')
      .select();
    
    expect(data.length).toBeGreaterThanOrEqual(2);
  });
});

describe('RLS Policies: Parent Access', () => {
  it('parent should see only their child's enrollment', async () => {
    const parentClient = createSupabaseClientWithRole('parent', { child_id: 'student-1' });
    
    const { data: studentData } = await parentClient
      .from('students')
      .select('*, enrollments(*)');
    
    // Should only see their own child
    expect(studentData).toHaveLength(1);
    expect(studentData[0].id).toBe('student-1');
  });
  
  it('parent should NOT see other children', async () => {
    const parentClient = createSupabaseClientWithRole('parent', { child_id: 'student-1' });
    
    const { data: otherStudent, error } = await parentClient
      .from('students')
      .select()
      .eq('id', 'student-2')
      .single();
    
    // Should fail (denied by RLS)
    expect(error).toBeTruthy();
  });
});
```

**4. Authorization Monitoring (Responsibility: Backend/Observability)**

Log all RLS denials:

```typescript
// lib/supabase.ts

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);

// Intercept errors to log RLS denials
supabase.on('error', (err) => {
  if (err.message.includes('403') || err.message.includes('Unauthorized')) {
    logger.warn('RLS denial detected', {
      error: err.message,
      user: session.user.id,
      role: session.user.user_metadata.role,
      branch_id: session.user.user_metadata.branch_id,
      timestamp: new Date().toISOString(),
    });
  }
});
```

Alert on suspicious RLS denials:

```typescript
// Suspicious pattern: user tries to access data outside their scope
// e.g., branch_manager tries to query branch_id they don't have access to
if (rlsDenialCount > 5) {
  await alertSecurityTeam({
    alert: 'High RLS denial rate detected',
    user_id: session.user.id,
    denial_count: rlsDenialCount,
    time_window: '1 hour',
    action: 'Review access logs, consider blocking user',
  });
}
```

**5. Documentation & Runbook (Responsibility: Documentation)**

Create RLS troubleshooting guide:

```markdown
# RLS Troubleshooting Runbook

## Issue: "User can't see their data"

1. Verify JWT claims in browser console:
   ```javascript
   const token = localStorage.getItem('sb-auth-token');
   const decoded = JSON.parse(atob(token.split('.')[1]));
   console.log(decoded);
   ```
   Expected output:
   ```json
   {
     "role": "branch_manager",
     "branch_id": "550e8400-e29b-41d4-a716-446655440000",
     "chain_id": "550e8400-e29b-41d4-a716-446655440001"
   }
   ```

2. Verify RLS policies exist:
   ```sql
   SELECT * FROM pg_policies WHERE schemaname = 'public';
   ```

3. Check if user has matching data:
   ```sql
   SELECT * FROM enrollments
   WHERE branch_id = '550e8400-e29b-41d4-a716-446655440000';
   ```

4. Test RLS manually (as branch_manager):
   ```sql
   SET request.jwt.claims = '{"role": "branch_manager", "branch_id": "550e8400-e29b-41d4-a716-446655440000"}';
   SELECT * FROM enrollments; -- Should return matching data only
   ```

## Issue: "User can see data they shouldn't"

1. Verify JWT role in claims
2. Check if RLS policy is too permissive
3. Run RLS test suite: `npm run test:rls`
```

**Validation Checklist (Before MVP Launch):**
- [ ] All sensitive tables have RLS policies documented in RLS_POLICY_AUDIT.md
- [ ] JWT claims validated in middleware for every request
- [ ] RLS policy tests cover all 7 roles
- [ ] Cross-branch data isolation tested (branch_manager@branch-1 cannot see branch-2)
- [ ] Cross-chain data isolation tested (branch_manager@chain-a cannot see chain-b data)
- [ ] RLS denials logged + monitored
- [ ] Runbook created for RLS troubleshooting

**Residual Risk:** LOW (post-mitigation, assuming comprehensive RLS testing + monitoring)

---

### R04: Supabase Cold-Start Latency (Score: 9, MEDIUM)

**Risk Description:**

Vercel Edge runs Next.js on serverless, which can experience cold starts (first request after idle period takes 1–2 seconds). For Vietnamese users with slower internet, cumulative latency could:
- Frustrate users (dashboard takes > 5 seconds to load)
- Hurt adoption during launch week
- Create impression of instability
- Lower user satisfaction scores

**Example Scenario:**
- User logs in, system is idle
- First request to chain-owner dashboard hits cold start (500ms)
- Supabase query takes 1000ms (combined 1.5s)
- User sees blank page for 1.5s, then data loads
- Repeat for 3–5 more page navigations = 7–10 seconds total
- User frustration: "System is slow"

**Likelihood:** 3 (Possible — serverless cold starts are well-documented, but manageable)  
**Impact:** 3 (Moderate — UX degradation, not data loss or compliance issue)

**Mitigation Plan:**

**1. Minimize Cold Starts (Responsibility: DevOps/Frontend)**

- Keep Next.js bundle small:
  - No `any` TypeScript (reduces bundle when strict mode is enforced)
  - Tree-shake unused code: `npm run analyze` to profile bundle
  - Use dynamic imports for heavy components:
    ```typescript
    const HeavyChart = dynamic(() => import('@/components/charts/revenue-chart'), {
      loading: () => <SkeletonLoader />,
    });
    ```

- Enable Vercel Function Warming:
  ```typescript
  // vercel.json
  {
    "crons": [{
      "path": "/api/health",
      "schedule": "*/5 * * * *" // Ping health check every 5 minutes
    }]
  }
  ```

**2. Optimize Query Performance (Responsibility: Backend/Database)**

- Use Supabase connection pooling (PgBouncer):
  - Vercel → PgBouncer pool → PostgreSQL
  - Reduces connection overhead on each request
  - Configure in Supabase dashboard: Pooling mode = Transaction

- Cache frequently-queried data:
  ```typescript
  // Memoize dashboard queries
  export async function getChainOwnerDashboard(chainId: string) {
    const cacheKey = `dashboard:${chainId}`;
    
    // Check cache first
    const cached = await redis.get(cacheKey);
    if (cached) return cached;
    
    // Fetch from DB
    const data = await supabase
      .from('enrollments')
      .select('*, payments(amount)');
    
    // Cache for 5 minutes
    await redis.setex(cacheKey, 300, JSON.stringify(data));
    return data;
  }
  ```

- Increment Static Regeneration (ISR) for dashboards:
  ```typescript
  // app/chain-owner/page.tsx
  export const revalidate = 300; // Revalidate every 5 minutes
  
  export default async function Dashboard() {
    const data = await getChainOwnerDashboard(chainId);
    return <DashboardComponent data={data} />;
  }
  ```

**3. User Perception Optimization (Responsibility: Frontend/UX)**

- Show skeleton loaders instead of blank page:
  ```typescript
  export function DashboardSkeleton() {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  
  // In dashboard page
  import { Suspense } from 'react';
  
  export default function Dashboard() {
    return (
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    );
  }
  ```

- Preload critical data:
  ```typescript
  // Prefetch user profile on login
  export async function postLoginRedirect() {
    const user = await supabase.auth.getSession();
    
    // Prefetch dashboard data while user is on welcome page
    prefetchQuery('dashboard', () => getChainOwnerDashboard(user.chain_id));
    
    // Redirect to dashboard (data already loading in background)
    redirect('/chain-owner');
  }
  ```

**4. Monitoring & Alerting (Responsibility: DevOps/Observability)**

- Track p95 latency by page:
  ```typescript
  // Vercel Analytics
  export function AnalyticsProvider({ children }) {
    useEffect(() => {
      // Track Core Web Vitals
      web-vitals.getCLS(console.log);
      web-vitals.getFID(console.log);
      web-vitals.getLCP(console.log);
    }, []);
    
    return children;
  }
  ```

- Alert if p95 latency > 3 seconds:
  ```
  IF vercel.performance.p95_latency > 3000 {
    ALERT: "Dashboard latency degraded"
    ACTION: Check Supabase query performance, enable caching
  }
  ```

**5. Load Testing (Responsibility: QA/Performance)**

- Test dashboard with 100+ concurrent users:
  ```bash
  npm run test:load -- --duration 5m --ramp-up 2m --users 100
  ```
  - Baseline: dashboard loads in < 2 seconds
  - SLA: p95 < 3 seconds under load
  - Alert: p95 > 3 seconds = investigation trigger

**Validation Checklist (Before MVP Launch):**
- [ ] Next.js bundle size < 500KB (gzipped)
- [ ] Connection pooling enabled in Supabase
- [ ] Dashboard queries cached (ISR + Redis)
- [ ] Skeleton loaders in place for all async sections
- [ ] Function warming enabled (health check every 5 min)
- [ ] Load test run: p95 latency < 3 seconds with 100 concurrent users
- [ ] Vercel Analytics dashboard shows CLS, FID, LCP metrics
- [ ] Alert configured for p95 latency > 3 seconds

**Residual Risk:** LOW (post-mitigation, assuming caching + warming in place)

---

### R05: Medium-Scale Concurrency Race Conditions (Score: 12, MEDIUM)

**Risk Description:**

EduFlow handles financial transactions (payments, credits, commissions) that could be affected by race conditions:
- Two accountants record payment for same enrollment simultaneously
- Payment status becomes inconsistent (partial + partial = over-payment)
- Commission calculation reads stale data
- Credit balance decreases twice for one make-up session

**Example Scenario (Race Condition):**
1. Student enrolled with 1.2M tuition, 50% upfront = 6M due now
2. Parent makes 6M payment (first 50%)
3. Accountant A opens payment form, sees enrollment status = "unpaid", amount needed = 6M
4. Accountant B opens payment form (same time), sees enrollment status = "unpaid", amount needed = 6M
5. Accountant A submits: +6M payment, updates status = "partial" ✓
6. Accountant B submits: +6M payment, updates status = "partial" ✓
7. System now shows 12M paid (over-payment), status = "partial" (should be "fully_paid")
8. Commission calculation fails, reconciliation discrepancy detected days later

**Likelihood:** 3 (Possible — depends on enrollment volume, concurrent users, payment velocity)  
**Impact:** 4 (Significant — payment reconciliation errors, commission disputes)

**Mitigation Plan:**

**1. Optimistic Locking (Responsibility: Backend/Database)**

Use `updated_at` timestamp to detect concurrent modifications:

```sql
-- Enrollments table with optimistic lock
CREATE TABLE enrollments (
  id UUID PRIMARY KEY,
  student_id UUID,
  tuition BIGINT,
  payment_status ENUM ('unpaid', 'partial', 'fully_paid'),
  updated_at TIMESTAMP DEFAULT now(),  -- Updated on every change
  _version INT DEFAULT 0 GENERATED ALWAYS AS (EXTRACT(EPOCH FROM updated_at)::INT) STORED  -- Version for optimistic lock
);
```

```typescript
// Server Action: recordPayment with optimistic lock

export async function recordPayment(
  enrollmentId: string,
  amount: number,
  enrollmentVersion: number // Current version when user loaded form
) {
  try {
    // Fetch current enrollment + version
    const { data: enrollment } = await supabase
      .from('enrollments')
      .select('tuition, payment_status, _version')
      .eq('id', enrollmentId)
      .single();
    
    // Check if enrollment was modified since form was loaded
    if (enrollment._version !== enrollmentVersion) {
      logger.warn('Concurrent payment detected', {
        enrollmentId,
        expectedVersion: enrollmentVersion,
        actualVersion: enrollment._version,
      });
      
      throw new Error(
        'This enrollment was modified by another user. Please refresh and try again.'
      );
    }
    
    // Calculate new payment status
    const { count: existingPayments } = await supabase
      .from('payments')
      .select('amount', { count: 'exact' })
      .eq('enrollment_id', enrollmentId);
    
    const paidSoFar = existingPayments.reduce((sum, p) => sum + p.amount, 0);
    const newTotal = paidSoFar + amount;
    const newStatus =
      newTotal >= enrollment.tuition ? 'fully_paid' : 'partial';
    
    // Atomic update: only proceed if _version still matches
    const { data: updated, error } = await supabase
      .from('enrollments')
      .update({
        payment_status: newStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', enrollmentId)
      .eq('_version', enrollmentVersion) // Optimistic lock check
      .select();
    
    if (error || !updated.length) {
      throw new Error('Enrollment was modified. Please try again.');
    }
    
    // Insert payment (transaction)
    const { data: payment } = await supabase
      .from('payments')
      .insert({
        enrollment_id: enrollmentId,
        amount,
        payment_date: new Date().toISOString(),
        status: 'completed',
      })
      .select();
    
    logger.info('Payment recorded', {
      enrollmentId,
      amount,
      newStatus,
      paymentId: payment[0].id,
    });
    
    return { success: true, newStatus, payment: payment[0] };
  } catch (err) {
    logger.error('Payment recording failed', { enrollmentId, amount, err });
    throw err;
  }
}
```

**2. Row-Level Locks for Critical Operations (Responsibility: Database)**

For high-contention operations, use explicit row locks:

```sql
-- Lock enrollment row for update
BEGIN TRANSACTION;

SELECT * FROM enrollments
WHERE id = 'enr-123'
FOR UPDATE; -- Prevents concurrent updates

-- Calculate payment status
INSERT INTO payments (...) VALUES (...);

-- Update enrollment atomically
UPDATE enrollments
SET payment_status = 'fully_paid', updated_at = now()
WHERE id = 'enr-123';

COMMIT;
```

In Supabase/Next.js (via Server Action):

```typescript
// Use Supabase's transaction semantics
export async function recordPaymentAtomic(enrollmentId: string, amount: number) {
  try {
    // Supabase client (anon key) respects RLS, so we use service role for transaction
    const serviceRoleClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_KEY! // Server-only, bypasses RLS for atomic operations
    );

    // Execute function that handles entire transaction server-side
    const { data, error } = await serviceRoleClient.rpc('record_payment_atomic', {
      p_enrollment_id: enrollmentId,
      p_amount: amount,
      p_user_id: session.user.id,
    });

    if (error) throw error;
    
    logger.info('Atomic payment recorded', { enrollmentId, data });
    return data;
  } catch (err) {
    logger.error('Atomic payment failed', { enrollmentId, err });
    throw err;
  }
}
```

Corresponding PostgreSQL function:

```sql
CREATE FUNCTION record_payment_atomic(
  p_enrollment_id UUID,
  p_amount BIGINT,
  p_user_id UUID
) RETURNS JSON AS $$
DECLARE
  v_enrollment RECORD;
  v_new_status TEXT;
  v_payment_id UUID;
BEGIN
  -- Lock enrollment row
  SELECT * INTO v_enrollment FROM enrollments
  WHERE id = p_enrollment_id
  FOR UPDATE;
  
  -- Calculate new status
  SELECT COALESCE(SUM(amount), 0) INTO v_paid_so_far
  FROM payments WHERE enrollment_id = p_enrollment_id;
  
  v_new_status := CASE
    WHEN (v_paid_so_far + p_amount) >= v_enrollment.tuition THEN 'fully_paid'
    ELSE 'partial'
  END;
  
  -- Insert payment
  INSERT INTO payments (enrollment_id, amount, status, recorded_by)
  VALUES (p_enrollment_id, p_amount, 'completed', p_user_id)
  RETURNING id INTO v_payment_id;
  
  -- Update enrollment
  UPDATE enrollments
  SET payment_status = v_new_status, updated_at = now()
  WHERE id = p_enrollment_id;
  
  -- Return result
  RETURN json_build_object(
    'payment_id', v_payment_id,
    'new_status', v_new_status,
    'enrollment_id', p_enrollment_id
  );
END;
$$ LANGUAGE plpgsql;
```

**3. Idempotent Operations (Responsibility: Backend)**

Design payment recording to be idempotent (safe to retry):

```typescript
export async function recordPaymentIdempotent(
  enrollmentId: string,
  amount: number,
  idempotencyKey: string // Unique per payment attempt (e.g., UUID from client)
) {
  try {
    // Check if payment with this idempotency key already exists
    const { data: existingPayment } = await supabase
      .from('payments')
      .select('id')
      .eq('enrollment_id', enrollmentId)
      .eq('idempotency_key', idempotencyKey)
      .single();
    
    if (existingPayment) {
      logger.info('Payment already recorded (idempotency)', {
        enrollmentId,
        paymentId: existingPayment.id,
        idempotencyKey,
      });
      return { success: true, paymentId: existingPayment.id, duplicate: true };
    }
    
    // Insert payment with idempotency key
    const { data: payment } = await supabase
      .from('payments')
      .insert({
        enrollment_id: enrollmentId,
        amount,
        idempotency_key: idempotencyKey,
        status: 'completed',
      })
      .select()
      .single();
    
    // Update enrollment status (safe if called multiple times)
    await updateEnrollmentStatus(enrollmentId);
    
    return { success: true, paymentId: payment.id, duplicate: false };
  } catch (err) {
    logger.error('Payment recording failed', { enrollmentId, err });
    throw err;
  }
}
```

**4. Testing for Race Conditions (Responsibility: QA)**

Simulate concurrent requests:

```typescript
// __tests__/concurrency.test.ts

import { describe, it, expect } from 'vitest';
import { recordPayment } from '@/actions/payment';

describe('Concurrency: Payment Recording', () => {
  it('should handle concurrent payments for same enrollment', async () => {
    const enrollmentId = 'enr-123';
    const amount1 = 3000000; // First 50%
    const amount2 = 3000000; // Second 50%
    
    // Simulate two concurrent payment submissions
    const [result1, result2] = await Promise.all([
      recordPayment(enrollmentId, amount1),
      recordPayment(enrollmentId, amount2),
    ]);
    
    // Both should succeed (or one should fail with version mismatch)
    expect(result1.success || result2.success).toBe(true);
    
    // Verify enrollment status is consistent
    const { data: enrollment } = await supabase
      .from('enrollments')
      .select('payment_status, payments(amount)')
      .eq('id', enrollmentId)
      .single();
    
    const totalPaid = enrollment.payments.reduce((sum, p) => sum + p.amount, 0);
    
    // Status should match total paid
    if (totalPaid >= enrollment.tuition) {
      expect(enrollment.payment_status).toBe('fully_paid');
    } else {
      expect(enrollment.payment_status).toBe('partial');
    }
  });
  
  it('should prevent double-credit for same make-up session', async () => {
    const studentId = 'stu-123';
    const enrollmentId = 'enr-123';
    
    // Simulate concurrent make-up credit deductions
    const [result1, result2] = await Promise.all([
      deductMakeUpCredit(studentId, enrollmentId),
      deductMakeUpCredit(studentId, enrollmentId),
    ]);
    
    // Only one should succeed
    const successCount = [result1.success, result2.success].filter(Boolean).length;
    expect(successCount).toBe(1);
    
    // Verify credit balance is correct
    const { data: credits } = await supabase
      .from('student_credits')
      .select('credit_balance')
      .eq('student_id', studentId)
      .eq('enrollment_id', enrollmentId)
      .single();
    
    expect(credits.credit_balance).toBeLessThanOrEqual(0);
  });
});
```

**5. Monitoring & Alerting (Responsibility: DevOps/Observability)**

- Track optimistic lock conflicts:
  ```typescript
  if (error.message.includes('Enrollment was modified')) {
    logger.warn('Optimistic lock conflict', { enrollmentId });
    // Metric: increment "payment_conflicts_per_hour"
  }
  ```

- Alert on version mismatch rate:
  ```
  IF payment_conflicts_per_hour > 10 {
    ALERT: "High optimistic lock conflict rate"
    ACTION: Review payment form usage, consider adding "reload" prompt
  }
  ```

**Validation Checklist (Before MVP Launch):**
- [ ] Optimistic locking implemented (updated_at timestamp + version check)
- [ ] Atomic payments via PostgreSQL function (row-level lock)
- [ ] Idempotency keys for all payment submissions
- [ ] Concurrency test: two simultaneous payments recorded correctly
- [ ] Concurrency test: double make-up credit prevention works
- [ ] Optimistic lock conflicts logged + monitored
- [ ] Enrollment status always consistent with payment total

**Residual Risk:** LOW (post-mitigation, assuming optimistic locking + atomic operations in place)

---

## 5. Medium-Risk Items (R06, R09, R11, R12)

### R06: JWT Custom Claims Misconfiguration (Score: 12, MEDIUM)

**Risk:** JWT claims (role, branch_id, chain_id) are set incorrectly, causing wrong role routing or RLS filters.

**Mitigation:**
- JWT claims set via database trigger on user creation (verified in middleware)
- Unit test: verify JWT includes all required claims for each role
- Monitor: alert if user receives wrong role claim

---

### R09: Data Integrity During Commission State Transitions (Score: 8, MEDIUM)

**Risk:** Commission status transitions (pending → paid → clawed_back) lack validation, causing invalid state combinations.

**Mitigation:**
- Define explicit state machine (pending | paid | disputed | clawed_back)
- Validate transitions at database level (trigger that prevents invalid transitions)
- Test: verify commission can transition only in allowed paths

---

### R11: Student Payment Status Calculation Errors (Score: 12, MEDIUM)

**Risk:** Enrollment payment_status incorrectly calculated, showing "partial" when should be "fully_paid".

**Mitigation:**
- Recalculate payment_status on every payment insert
- Trigger: auto-update enrollment.payment_status based on SUM(payments.amount) vs tuition
- Nightly reconciliation: verify all enrollments have correct payment_status
- Alert on inconsistencies

---

### R12: Attendance Record Tampering / Audit Trail Bypass (Score: 8, MEDIUM)

**Risk:** Attendance records (used for claw-back, commission calculation) are modified after session date, compromising audit trail.

**Mitigation:**
- Lock attendance records after session date (cannot be updated, only corrected via audit log)
- Trigger: prevent UPDATE on attendance where session_date is in past
- Allow corrections only via separate "correction" workflow (logged separately)
- Audit trail shows all corrections with reason + approver

---

## 6. Low-Risk Items (R07, R08, R10, R13)

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|-----------|
| **R07: Misa CSV format drift** | 2 | 3 | Version export format in CSV header; accountant tests before using |
| **R08: Supabase rate limits** | 2 | 3 | Monitor connection pool; implement request throttling if needed |
| **R10: Tailscale network dependency** | 2 | 2 | Document fallback (VPN + SSH); no SLA impact for MVP |
| **R13: Make-up credit balance inconsistency** | 2 | 3 | Trigger: validate credit balance >= 0 after deduction |

---

## 7. Residual Risk Summary

After implementing mitigations above:

| Risk | Pre-Mitigation | Post-Mitigation | Status |
|------|----------------|-----------------|--------|
| R01: Tuition non-refundability | HIGH | LOW | UI disclosure + legal review |
| R02: Commission claw-back accuracy | HIGH | LOW | Atomic logic + reconciliation |
| R03: RLS misconfiguration | MEDIUM | LOW | Comprehensive policy testing |
| R04: Cold-start latency | MEDIUM | LOW | Caching + function warming |
| R05: Concurrency race conditions | MEDIUM | LOW | Optimistic locking + atomic ops |
| R06–R13 (others) | LOW–MEDIUM | LOW | Feature-specific mitigations |

**Overall System Residual Risk Level: MEDIUM → LOW (post-launch)**

---

## 8. Risk Monitoring Strategy

### Continuous Monitoring (Monthly)

1. **Commission Reconciliation Report** (Accountant)
   - Run nightly reconciliation job
   - Track claw-back discrepancies
   - Alert if discrepancies > 0

2. **Payment Status Accuracy** (Accountant)
   - Verify enrollment payment_status matches payment total
   - Reconciliation report: list mismatches
   - Alert if mismatches > 0

3. **RLS Denial Rate** (Security)
   - Track 403 errors by user role
   - Alert if denial rate > 5 per hour per user
   - Investigate unauthorized access attempts

4. **Concurrency Conflicts** (Backend)
   - Count optimistic lock conflicts per day
   - Alert if > 10 per day (indicates high contention)

### Quarterly Risk Review

- Re-assess likelihood × impact scores
- Review realized incidents (if any)
- Update mitigation status
- Identify new risks from user feedback

### Annual Risk Assessment

- Full re-assessment of top-10 risks
- Threat modeling session (security team)
- Compliance review (legal)
- Infrastructure scalability review (DevOps)

---

## 9. Risk Escalation Path

**Critical Risk (HIGH after mitigation):**
- Escalate to: Product Lead + Engineering Lead + Legal (if compliance-related)
- Action: Consider delaying launch or narrowing scope
- Timeline: Immediate response required

**High Risk (MEDIUM after mitigation):**
- Escalate to: Engineering Lead + Product Lead
- Action: Assign owner, create plan, track progress
- Timeline: Must be resolved before launch

**Medium Risk (LOW after mitigation):**
- Escalate to: Engineering Lead
- Action: Create ticket, schedule for implementation
- Timeline: Can be addressed post-launch if necessary

---

## 10. Document History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-05-19 | harrynggg | Initial risk assessment for EduFlow MVP. 13 risks identified, 5 high-priority mitigations detailed. |

---

**End of Risk Assessment v1.0**
