/**
 * Shared accountant-module DTOs.
 *
 * NOT marked `server-only` — these are pure types + constants imported by
 * both server-side fetchers and the client form components.
 *
 * Issue: #23
 */

import { DEFAULT_EXPENSE_APPROVAL_THRESHOLD_VND } from '@/lib/constants/finance';
import type {
  CommissionStatus,
  CurriculumType,
  ExpenseCategory,
  ExpenseStatus,
  PaymentMethod,
  PaymentStatus,
} from '@/lib/types/database';

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
  ewallet: 'E-wallet',
  credit: 'Make-up credit',
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pending: 'Pending',
  completed: 'Completed',
  refunded: 'Voided',
};

export const COMMISSION_STATUS_LABEL: Record<CommissionStatus, string> = {
  pending: 'Pending',
  payable: 'Payable',
  paid: 'Paid',
  clawed_back: 'Clawed back',
  disputed: 'Disputed',
};

export const EXPENSE_STATUS_LABEL: Record<ExpenseStatus, string> = {
  pending: 'Pending approval',
  approved: 'Approved',
  paid: 'Paid',
};

export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  salary: 'Teacher salary',
  rent: 'Rent',
  utilities: 'Utilities',
  marketing: 'Marketing',
  materials: 'Materials',
  other: 'Other',
};

export const CURRICULUM_LABEL: Record<CurriculumType, string> = {
  group: 'Group',
  private: 'Private',
  ielts: 'IELTS',
  business: 'Business English',
};

export interface PaymentListRow {
  id: string;
  enrollment_id: string;
  student_name: string;
  branch_name: string;
  branch_id: string;
  amount: number;
  payment_method: PaymentMethod;
  payment_date: string;
  status: PaymentStatus;
  created_at: string;
  tuition_amount: number;
  amount_paid_total: number;
}

export interface DuplicatePayment {
  id: string;
  amount: number;
  payment_date: string;
  created_at: string;
}

export interface OutstandingEnrollmentRow {
  enrollment_id: string;
  student_name: string;
  class_name: string;
  branch_name: string;
  branch_id: string;
  tuition_amount: number;
  amount_paid: number;
  outstanding: number;
  next_due_date: string | null;
  payment_status: 'unpaid' | 'partial' | 'fully_paid';
  consultant_name: string | null;
  days_overdue: number | null;
}

export interface ExpenseListRow {
  id: string;
  branch_id: string;
  branch_name: string;
  amount: number;
  category: ExpenseCategory;
  description: string;
  status: ExpenseStatus;
  expense_date: string;
  invoice_file: string | null;
  recorded_by: string | null;
  created_at: string;
}

export interface CommissionLedgerRow {
  id: string;
  status: CommissionStatus;
  claw_back: boolean;
  earned_amount: number;
  paid_amount: number;
  rate: number;
  claw_back_reason: string | null;
  claw_back_date: string | null;
  enrollment_id: string;
  tuition_amount: number;
  student_name: string;
  consultant_name: string;
  consultant_id: string;
  branch_name: string;
  branch_id: string;
  batch_id: string | null;
  created_at: string;
}

export interface BatchSummary {
  id: string;
  branch_id: string;
  branch_name: string;
  month: string;
  approved_by: string;
  approved_at: string;
  total_amount: number;
  commission_count: number;
  notes: string | null;
}

export interface MonthlyBatchPreview {
  branch_id: string;
  branch_name: string;
  payable_total: number;
  payable_count: number;
  already_approved: boolean;
}

export interface VatBucket {
  curriculum: CurriculumType;
  taxable_revenue: number;
  vat_amount: number;
  payment_count: number;
}

export interface VatReport {
  month: string;
  branch_id: string | null;
  buckets: VatBucket[];
  taxable_total: number;
  vat_total: number;
  non_taxable_total: number;
  needs_review_count: number;
  needs_review_total: number;
}

export interface MisaRow {
  date: string;
  account_code: string;
  description: string;
  debit: number;
  credit: number;
}

export interface AppealDetailRow {
  id: string;
  reason: string;
  status: 'open' | 'upheld' | 'rejected';
  decision_at: string | null;
  decision_reason: string | null;
  created_at: string;
  commission_id: string;
  commission_amount: number;
  consultant_name: string;
  student_name: string;
  class_name: string;
  sessions_attended: number;
  claw_back_threshold: number;
  claw_back_date: string | null;
}

export interface AccountantDashboardKpis {
  revenueMtd: number;
  outstandingCount: number;
  pendingExpenseApprovals: number;
  openAppeals: number;
  commissionPayableTotal: number;
  overdueCount: number;
}

export const NEEDS_APPROVAL_FALLBACK_THRESHOLD =
  DEFAULT_EXPENSE_APPROVAL_THRESHOLD_VND;
