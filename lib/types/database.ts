/**
 * Database type definitions for EduFlow.
 *
 * Hand-curated baseline matching `supabase/migrations/*.sql`. This file
 * mirrors what `supabase gen types typescript --local` would emit but is
 * checked in so the app type-checks even before the local Supabase stack is
 * started.
 *
 * Long-term: regenerate via the Supabase CLI after every schema change.
 *
 * Source of truth: .pms/knowledge/docs/data-model.md
 * Tracking issue: #15
 */

// ============================================================================
// JSON primitive (Supabase convention)
// ============================================================================
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

// ============================================================================
// Enums
// ============================================================================
export type UserRole =
  | 'chain_owner'
  | 'branch_manager'
  | 'sales_consultant'
  | 'teacher'
  | 'accountant'
  | 'parent'
  | 'student';

export type BranchStatus = 'active' | 'inactive';

export type CurriculumType = 'group' | 'private' | 'ielts' | 'business';

export type ClassStatus = 'planning' | 'active' | 'completed' | 'cancelled';

export type EnrollmentStatus =
  | 'active'
  | 'on_leave'
  | 'dropped'
  | 'graduated';

export type EnrollmentPaymentStatus = 'unpaid' | 'partial' | 'fully_paid';

export type StudentCreditType =
  | 'enrolled_allocation'
  | 'makeup_from_absence'
  | 'purchased'
  | 'used_for_makeup'
  | 'expired';

export type AttendanceStatus = 'present' | 'absent' | 'excused' | 'makeup';

export type PaymentMethod = 'cash' | 'bank_transfer' | 'ewallet' | 'credit';

export type PaymentStatus = 'pending' | 'completed' | 'refunded';

export type CommissionStatus =
  | 'pending'
  | 'paid'
  | 'disputed'
  | 'payable'
  | 'clawed_back';

// --- sales pipeline (#20) ---------------------------------------------------
export type LeadSource = 'referral' | 'walk_in' | 'online' | 'other';

export type LeadStage =
  | 'cold'
  | 'demo_scheduled'
  | 'demo_done'
  | 'interested'
  | 'contract_signed'
  | 'enrolled'
  | 'dropped';

export type CommissionAppealStatus = 'open' | 'upheld' | 'rejected';

/** One entry in `leads.interactions` JSONB array (US-SC.1). */
export interface LeadInteractionEntry {
  date: string;
  type: 'call' | 'demo' | 'meeting' | 'contract' | 'note';
  notes: string;
  next_follow_up: string | null;
}

export type ExpenseCategory =
  | 'salary'
  | 'rent'
  | 'utilities'
  | 'marketing'
  | 'materials'
  | 'other';

export type ExpenseStatus = 'pending' | 'approved' | 'paid';

export type LeaveRequestStatus = 'pending' | 'approved' | 'denied' | 'used';

export type MakeupRequestStatus = 'pending' | 'approved' | 'denied' | 'used';

export type MakeupRequestedBy = 'student' | 'parent' | 'manager';

export type AuditAction = 'INSERT' | 'UPDATE' | 'DELETE';

export type ExpenseApprovalAction = 'approve' | 'reject' | 'request_details';

// ============================================================================
// Row / Insert / Update shapes
// ============================================================================
// Convention:
//   Row    = result of SELECT * FROM <table>
//   Insert = payload accepted by INSERT (defaults & generated cols optional)
//   Update = payload accepted by UPDATE (all fields optional)

// --- chains -----------------------------------------------------------------
export interface ChainRow {
  id: string;
  name: string;
  owner_id: string;
  country_code: string;
  created_at: string;
  updated_at: string;
}
export type ChainInsert = {
  id?: string;
  name: string;
  owner_id: string;
  country_code?: string;
  created_at?: string;
  updated_at?: string;
};
export type ChainUpdate = Partial<ChainInsert>;

// --- branches ---------------------------------------------------------------
export interface BranchRow {
  id: string;
  chain_id: string;
  name: string;
  address: string | null;
  phone: string | null;
  status: BranchStatus;
  manager_user_id: string | null;
  created_at: string;
  updated_at: string;
}
export type BranchInsert = {
  id?: string;
  chain_id: string;
  name: string;
  address?: string | null;
  phone?: string | null;
  status?: BranchStatus;
  manager_user_id?: string | null;
  created_at?: string;
  updated_at?: string;
};
export type BranchUpdate = Partial<BranchInsert>;

// --- user_profiles ----------------------------------------------------------
export interface UserProfileRow {
  id: string;
  chain_id: string;
  branch_id: string | null;
  role: UserRole;
  full_name: string;
  email: string;
  phone: string | null;
  created_at: string;
  updated_at: string;
}
export type UserProfileInsert = {
  id: string;
  chain_id: string;
  branch_id?: string | null;
  role: UserRole;
  full_name: string;
  email: string;
  phone?: string | null;
  created_at?: string;
  updated_at?: string;
};
export type UserProfileUpdate = Partial<UserProfileInsert>;

// --- classes ----------------------------------------------------------------
export interface ClassRow {
  id: string;
  chain_id: string;
  branch_id: string;
  name: string;
  teacher_id: string | null;
  curriculum_type: CurriculumType;
  tuition_per_student: number;
  capacity: number;
  schedule: Json;
  start_date: string;
  end_date: string;
  status: ClassStatus;
  created_at: string;
  updated_at: string;
}
export type ClassInsert = {
  id?: string;
  chain_id: string;
  branch_id: string;
  name: string;
  teacher_id?: string | null;
  curriculum_type: CurriculumType;
  tuition_per_student: number;
  capacity: number;
  schedule: Json;
  start_date: string;
  end_date: string;
  status?: ClassStatus;
  created_at?: string;
  updated_at?: string;
};
export type ClassUpdate = Partial<ClassInsert>;

// --- class_sessions ---------------------------------------------------------
export interface ClassSessionRow {
  id: string;
  class_id: string;
  session_date: string;
  session_time: string;
  room: string | null;
  created_at: string;
}
export type ClassSessionInsert = {
  id?: string;
  class_id: string;
  session_date: string;
  session_time: string;
  room?: string | null;
  created_at?: string;
};
export type ClassSessionUpdate = Partial<ClassSessionInsert>;

// --- students ---------------------------------------------------------------
export interface StudentRow {
  id: string;
  chain_id: string;
  branch_id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  date_of_birth: string | null;
  parent_id: string | null;
  photo_url: string | null;
  created_at: string;
  updated_at: string;
}
export type StudentInsert = {
  id?: string;
  chain_id: string;
  branch_id: string;
  first_name: string;
  last_name: string;
  email?: string | null;
  phone?: string | null;
  date_of_birth?: string | null;
  parent_id?: string | null;
  photo_url?: string | null;
  created_at?: string;
  updated_at?: string;
};
export type StudentUpdate = Partial<StudentInsert>;

// --- enrollments ------------------------------------------------------------
export interface EnrollmentRow {
  id: string;
  chain_id: string;
  branch_id: string;
  student_id: string;
  class_id: string;
  sales_consultant_id: string | null;
  tuition_amount: number;
  payment_terms: Json;
  non_refundable_acknowledged: boolean;
  status: EnrollmentStatus;
  payment_status: EnrollmentPaymentStatus;
  sessions_attended: number;
  created_at: string;
  updated_at: string;
}
export type EnrollmentInsert = {
  id?: string;
  chain_id: string;
  branch_id: string;
  student_id: string;
  class_id: string;
  sales_consultant_id?: string | null;
  tuition_amount: number;
  payment_terms: Json;
  non_refundable_acknowledged?: boolean;
  status?: EnrollmentStatus;
  payment_status?: EnrollmentPaymentStatus;
  sessions_attended?: number;
  created_at?: string;
  updated_at?: string;
};
export type EnrollmentUpdate = Partial<EnrollmentInsert>;

// --- student_credits --------------------------------------------------------
export interface StudentCreditRow {
  id: string;
  student_id: string;
  branch_id: string;
  enrollment_id: string | null;
  credit_type: StudentCreditType;
  amount_change: number;
  credit_balance: number;
  reason: string | null;
  transaction_date: string;
  created_at: string;
}
export type StudentCreditInsert = {
  id?: string;
  student_id: string;
  branch_id: string;
  enrollment_id?: string | null;
  credit_type: StudentCreditType;
  amount_change: number;
  credit_balance: number;
  reason?: string | null;
  transaction_date?: string;
  created_at?: string;
};
export type StudentCreditUpdate = Partial<StudentCreditInsert>;

// --- credit_packages --------------------------------------------------------
export interface CreditPackageRow {
  id: string;
  chain_id: string;
  name: string;
  credits_count: number;
  price_vnd: number;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}
export type CreditPackageInsert = {
  id?: string;
  chain_id: string;
  name: string;
  credits_count: number;
  price_vnd: number;
  is_active?: boolean;
  sort_order?: number;
  created_at?: string;
  updated_at?: string;
};
export type CreditPackageUpdate = Partial<CreditPackageInsert>;

// --- attendance -------------------------------------------------------------
export interface AttendanceRow {
  id: string;
  chain_id: string;
  branch_id: string;
  enrollment_id: string;
  class_id: string;
  student_id: string;
  session_date: string;
  status: AttendanceStatus;
  feedback_score: number | null;
  feedback_comment: string | null;
  locked: boolean;
  marked_by: string | null;
  created_at: string;
  updated_at: string;
}
export type AttendanceInsert = {
  id?: string;
  chain_id: string;
  branch_id: string;
  enrollment_id: string;
  class_id: string;
  student_id: string;
  session_date: string;
  status: AttendanceStatus;
  feedback_score?: number | null;
  feedback_comment?: string | null;
  locked?: boolean;
  marked_by?: string | null;
  created_at?: string;
  updated_at?: string;
};
export type AttendanceUpdate = Partial<AttendanceInsert>;

// --- payments ---------------------------------------------------------------
export interface PaymentRow {
  id: string;
  chain_id: string;
  branch_id: string;
  enrollment_id: string;
  amount: number;
  payment_method: PaymentMethod;
  payment_date: string;
  recorded_by: string | null;
  receipt_file: string | null;
  status: PaymentStatus;
  created_at: string;
  updated_at: string;
}
export type PaymentInsert = {
  id?: string;
  chain_id: string;
  branch_id: string;
  enrollment_id: string;
  amount: number;
  payment_method: PaymentMethod;
  payment_date?: string;
  recorded_by?: string | null;
  receipt_file?: string | null;
  status?: PaymentStatus;
  created_at?: string;
  updated_at?: string;
};
export type PaymentUpdate = Partial<PaymentInsert>;

// --- commissions ------------------------------------------------------------
export interface CommissionRow {
  id: string;
  chain_id: string;
  branch_id: string;
  enrollment_id: string;
  user_id: string;
  earned_amount: number;
  paid_amount: number;
  rate: number;
  status: CommissionStatus;
  claw_back: boolean;
  claw_back_reason: string | null;
  claw_back_date: string | null;
  sessions_attended: number;
  claw_back_threshold: number;
  commission_rule_id: string | null;
  commission_rule_version: number | null;
  /** Set by the accountant Approve-Batch action (#23). */
  batch_id: string | null;
  created_at: string;
  updated_at: string;
}
export type CommissionInsert = {
  id?: string;
  chain_id: string;
  branch_id: string;
  enrollment_id: string;
  user_id: string;
  earned_amount: number;
  paid_amount?: number;
  rate: number;
  status?: CommissionStatus;
  claw_back?: boolean;
  claw_back_reason?: string | null;
  claw_back_date?: string | null;
  sessions_attended?: number;
  claw_back_threshold?: number;
  commission_rule_id?: string | null;
  commission_rule_version?: number | null;
  batch_id?: string | null;
  created_at?: string;
  updated_at?: string;
};
export type CommissionUpdate = Partial<CommissionInsert>;

// --- commission_batches (#23) -----------------------------------------------
export interface CommissionBatchRow {
  id: string;
  chain_id: string;
  branch_id: string;
  /** First-of-month DATE — DB CHECK enforces day = 1. */
  month: string;
  approved_by: string;
  approved_at: string;
  total_amount: number;
  commission_count: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}
export type CommissionBatchInsert = {
  id?: string;
  chain_id: string;
  branch_id: string;
  month: string;
  approved_by: string;
  approved_at?: string;
  total_amount?: number;
  commission_count?: number;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
};
export type CommissionBatchUpdate = Partial<CommissionBatchInsert>;

// --- leads (#20) ------------------------------------------------------------
export interface LeadRow {
  id: string;
  chain_id: string;
  branch_id: string;
  consultant_id: string;
  prospect_name: string;
  phone: string | null;
  email: string | null;
  source: LeadSource;
  interested_curriculum: CurriculumType | null;
  stage: LeadStage;
  interactions: Json;
  enrollment_id: string | null;
  dropped_reason: string | null;
  last_interaction_at: string | null;
  created_at: string;
  updated_at: string;
}
export type LeadInsert = {
  id?: string;
  chain_id: string;
  branch_id: string;
  consultant_id: string;
  prospect_name: string;
  phone?: string | null;
  email?: string | null;
  source?: LeadSource;
  interested_curriculum?: CurriculumType | null;
  stage?: LeadStage;
  interactions?: Json;
  enrollment_id?: string | null;
  dropped_reason?: string | null;
  last_interaction_at?: string | null;
  created_at?: string;
  updated_at?: string;
};
export type LeadUpdate = Partial<LeadInsert>;

// --- commission_appeals (#20) -----------------------------------------------
export interface CommissionAppealRow {
  id: string;
  chain_id: string;
  commission_id: string;
  consultant_id: string;
  reason: string;
  status: CommissionAppealStatus;
  accountant_user_id: string | null;
  decision_at: string | null;
  decision_reason: string | null;
  created_at: string;
  updated_at: string;
}
export type CommissionAppealInsert = {
  id?: string;
  chain_id: string;
  commission_id: string;
  consultant_id: string;
  reason: string;
  status?: CommissionAppealStatus;
  accountant_user_id?: string | null;
  decision_at?: string | null;
  decision_reason?: string | null;
  created_at?: string;
  updated_at?: string;
};
export type CommissionAppealUpdate = Partial<CommissionAppealInsert>;

// --- expenses ---------------------------------------------------------------
export interface ExpenseRow {
  id: string;
  chain_id: string;
  branch_id: string;
  amount: number;
  category: ExpenseCategory;
  description: string;
  status: ExpenseStatus;
  invoice_file: string | null;
  recorded_by: string | null;
  approved_by: string | null;
  expense_date: string;
  created_at: string;
  updated_at: string;
}
export type ExpenseInsert = {
  id?: string;
  chain_id: string;
  branch_id: string;
  amount: number;
  category: ExpenseCategory;
  description: string;
  status?: ExpenseStatus;
  invoice_file?: string | null;
  recorded_by?: string | null;
  approved_by?: string | null;
  expense_date?: string;
  created_at?: string;
  updated_at?: string;
};
export type ExpenseUpdate = Partial<ExpenseInsert>;

// --- teacher_availability ---------------------------------------------------
export interface TeacherAvailabilityRow {
  id: string;
  teacher_id: string;
  unavailable_from: string;
  unavailable_to: string;
  reason: string | null;
  created_at: string;
}
export type TeacherAvailabilityInsert = {
  id?: string;
  teacher_id: string;
  unavailable_from: string;
  unavailable_to: string;
  reason?: string | null;
  created_at?: string;
};
export type TeacherAvailabilityUpdate = Partial<TeacherAvailabilityInsert>;

// --- leave_requests ---------------------------------------------------------
export interface LeaveRequestRow {
  id: string;
  chain_id: string;
  branch_id: string;
  teacher_id: string;
  from_date: string;
  to_date: string;
  substitute_teacher_id: string | null;
  reason: string;
  status: LeaveRequestStatus;
  denied_reason: string | null;
  approved_by: string | null;
  created_at: string;
  updated_at: string;
}
export type LeaveRequestInsert = {
  id?: string;
  chain_id: string;
  branch_id: string;
  teacher_id: string;
  from_date: string;
  to_date: string;
  substitute_teacher_id?: string | null;
  reason: string;
  status?: LeaveRequestStatus;
  denied_reason?: string | null;
  approved_by?: string | null;
  created_at?: string;
  updated_at?: string;
};
export type LeaveRequestUpdate = Partial<LeaveRequestInsert>;

// --- makeup_requests --------------------------------------------------------
export interface MakeupRequestRow {
  id: string;
  chain_id: string;
  branch_id: string;
  enrollment_id: string;
  absent_session_id: string;
  requested_slot_id: string;
  status: MakeupRequestStatus;
  requested_by: MakeupRequestedBy;
  manager_response: string | null;
  created_at: string;
  updated_at: string;
}
export type MakeupRequestInsert = {
  id?: string;
  chain_id: string;
  branch_id: string;
  enrollment_id: string;
  absent_session_id: string;
  requested_slot_id: string;
  status?: MakeupRequestStatus;
  requested_by: MakeupRequestedBy;
  manager_response?: string | null;
  created_at?: string;
  updated_at?: string;
};
export type MakeupRequestUpdate = Partial<MakeupRequestInsert>;

// --- audit_logs -------------------------------------------------------------
export interface AuditLogRow {
  id: string;
  chain_id: string;
  table_name: string;
  action: AuditAction;
  old_data: Json | null;
  new_data: Json | null;
  user_id: string | null;
  ip_address: string | null;
  created_at: string;
}
export type AuditLogInsert = {
  id?: string;
  chain_id: string;
  table_name: string;
  action: AuditAction;
  old_data?: Json | null;
  new_data?: Json | null;
  user_id?: string | null;
  ip_address?: string | null;
  created_at?: string;
};
export type AuditLogUpdate = Partial<AuditLogInsert>;

// --- commission_rules (Chain Owner — US-CO.2) -------------------------------
export interface CommissionRuleRow {
  id: string;
  chain_id: string;
  role: UserRole;
  rate: number;
  claw_back_sessions: number;
  notes: string | null;
  effective_from: string;
  effective_to: string | null;
  is_retro_override: boolean;
  override_reason: string | null;
  version: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}
export type CommissionRuleInsert = {
  id?: string;
  chain_id: string;
  role: UserRole;
  rate: number;
  claw_back_sessions?: number;
  notes?: string | null;
  effective_from?: string;
  effective_to?: string | null;
  is_retro_override?: boolean;
  override_reason?: string | null;
  version?: number;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
};
export type CommissionRuleUpdate = Partial<CommissionRuleInsert>;

// --- chain_settings (Chain Owner — US-CO.3 / US-CO.4 / US-CO.5) -------------
export interface ChainSettingRow {
  chain_id: string;
  expense_approval_threshold: number;
  leave_exception_threshold: number;
  next_misa_account_seq: number;
  created_at: string;
  updated_at: string;
}
export type ChainSettingInsert = {
  chain_id: string;
  expense_approval_threshold?: number;
  leave_exception_threshold?: number;
  next_misa_account_seq?: number;
  created_at?: string;
  updated_at?: string;
};
export type ChainSettingUpdate = Partial<ChainSettingInsert>;

// --- daily_revenue_close (Branch Manager — US-BM.4) -------------------------
export interface DailyRevenueCloseRow {
  id: string;
  chain_id: string;
  branch_id: string;
  close_date: string;
  total_cash: number;
  total_bank: number;
  total_ewallet: number;
  total_credit: number;
  total_recorded: number;
  expected_total: number;
  discrepancy: number;
  notes: string | null;
  closed_by: string;
  is_locked: boolean;
  reopened_at: string | null;
  reopened_by: string | null;
  reopen_reason: string | null;
  created_at: string;
  updated_at: string;
}
export type DailyRevenueCloseInsert = {
  id?: string;
  chain_id: string;
  branch_id: string;
  close_date: string;
  total_cash?: number;
  total_bank?: number;
  total_ewallet?: number;
  total_credit?: number;
  total_recorded?: number;
  expected_total?: number;
  discrepancy?: number;
  notes?: string | null;
  closed_by: string;
  is_locked?: boolean;
  reopened_at?: string | null;
  reopened_by?: string | null;
  reopen_reason?: string | null;
  created_at?: string;
  updated_at?: string;
};
export type DailyRevenueCloseUpdate = Partial<DailyRevenueCloseInsert>;

// --- expense_approval_log (Chain Owner — US-CO.4) ---------------------------
export interface ExpenseApprovalLogRow {
  id: string;
  chain_id: string;
  expense_id: string;
  action: ExpenseApprovalAction;
  reason: string | null;
  acted_by: string;
  created_at: string;
}
export type ExpenseApprovalLogInsert = {
  id?: string;
  chain_id: string;
  expense_id: string;
  action: ExpenseApprovalAction;
  reason?: string | null;
  acted_by: string;
  created_at?: string;
};
export type ExpenseApprovalLogUpdate = Partial<ExpenseApprovalLogInsert>;

// ============================================================================
// Supabase-compatible Database envelope
// ============================================================================
// Shape matches what `supabase-js` expects from `createClient<Database>()`.
export interface Database {
  public: {
    Tables: {
      chains: {
        Row: ChainRow;
        Insert: ChainInsert;
        Update: ChainUpdate;
      };
      branches: {
        Row: BranchRow;
        Insert: BranchInsert;
        Update: BranchUpdate;
      };
      user_profiles: {
        Row: UserProfileRow;
        Insert: UserProfileInsert;
        Update: UserProfileUpdate;
      };
      classes: {
        Row: ClassRow;
        Insert: ClassInsert;
        Update: ClassUpdate;
      };
      class_sessions: {
        Row: ClassSessionRow;
        Insert: ClassSessionInsert;
        Update: ClassSessionUpdate;
      };
      students: {
        Row: StudentRow;
        Insert: StudentInsert;
        Update: StudentUpdate;
      };
      enrollments: {
        Row: EnrollmentRow;
        Insert: EnrollmentInsert;
        Update: EnrollmentUpdate;
      };
      student_credits: {
        Row: StudentCreditRow;
        Insert: StudentCreditInsert;
        Update: StudentCreditUpdate;
      };
      attendance: {
        Row: AttendanceRow;
        Insert: AttendanceInsert;
        Update: AttendanceUpdate;
      };
      payments: {
        Row: PaymentRow;
        Insert: PaymentInsert;
        Update: PaymentUpdate;
      };
      commissions: {
        Row: CommissionRow;
        Insert: CommissionInsert;
        Update: CommissionUpdate;
      };
      expenses: {
        Row: ExpenseRow;
        Insert: ExpenseInsert;
        Update: ExpenseUpdate;
      };
      teacher_availability: {
        Row: TeacherAvailabilityRow;
        Insert: TeacherAvailabilityInsert;
        Update: TeacherAvailabilityUpdate;
      };
      leave_requests: {
        Row: LeaveRequestRow;
        Insert: LeaveRequestInsert;
        Update: LeaveRequestUpdate;
      };
      makeup_requests: {
        Row: MakeupRequestRow;
        Insert: MakeupRequestInsert;
        Update: MakeupRequestUpdate;
      };
      audit_logs: {
        Row: AuditLogRow;
        Insert: AuditLogInsert;
        Update: AuditLogUpdate;
      };
      commission_rules: {
        Row: CommissionRuleRow;
        Insert: CommissionRuleInsert;
        Update: CommissionRuleUpdate;
      };
      chain_settings: {
        Row: ChainSettingRow;
        Insert: ChainSettingInsert;
        Update: ChainSettingUpdate;
      };
      expense_approval_log: {
        Row: ExpenseApprovalLogRow;
        Insert: ExpenseApprovalLogInsert;
        Update: ExpenseApprovalLogUpdate;
      };
      daily_revenue_close: {
        Row: DailyRevenueCloseRow;
        Insert: DailyRevenueCloseInsert;
        Update: DailyRevenueCloseUpdate;
      };
      credit_packages: {
        Row: CreditPackageRow;
        Insert: CreditPackageInsert;
        Update: CreditPackageUpdate;
      };
      leads: {
        Row: LeadRow;
        Insert: LeadInsert;
        Update: LeadUpdate;
      };
      commission_appeals: {
        Row: CommissionAppealRow;
        Insert: CommissionAppealInsert;
        Update: CommissionAppealUpdate;
      };
      commission_batches: {
        Row: CommissionBatchRow;
        Insert: CommissionBatchInsert;
        Update: CommissionBatchUpdate;
      };
    };
    Views: {
      commission_summary: {
        Row: {
          user_id: string;
          full_name: string;
          pending_earned: number;
          paid_amount: number;
          clawed_back_amount: number;
          pending_count: number;
          claw_back_count: number;
        };
      };
      enrollment_payment_status_view: {
        Row: {
          enrollment_id: string;
          student_id: string;
          tuition_amount: number;
          amount_paid: number;
          outstanding_balance: number;
          payment_status: EnrollmentPaymentStatus;
          payment_terms: Json;
        };
      };
      student_attendance_summary: {
        Row: {
          student_id: string;
          enrollment_id: string;
          sessions_present: number;
          sessions_absent: number;
          sessions_excused: number;
          total_sessions: number;
          attendance_percentage: number;
        };
      };
      v_branch_revenue_monthly: {
        Row: {
          chain_id: string;
          branch_id: string;
          branch_name: string;
          branch_status: BranchStatus;
          month: string;
          curriculum_type: CurriculumType;
          revenue: number;
          payment_count: number;
          last_payment_date: string;
        };
      };
      v_teacher_utilization: {
        Row: {
          teacher_id: string;
          full_name: string;
          chain_id: string;
          branch_id: string | null;
          leave_days_ytd: number;
          sessions_scheduled: number;
          sessions_absent: number;
          absence_percentage: number;
        };
      };
      v_chain_kpis: {
        Row: {
          chain_id: string;
          chain_name: string;
          active_branches: number;
          total_branches: number;
          active_students: number;
          ytd_revenue: number;
          mtd_revenue: number;
        };
      };
      v_consultant_commission_summary: {
        Row: {
          consultant_id: string;
          chain_id: string;
          month: string;
          earned_total: number;
          pending_total: number | null;
          payable_total: number | null;
          paid_total: number | null;
          clawed_back_total: number | null;
          row_count: number;
        };
      };
      v_branch_daily_revenue: {
        Row: {
          chain_id: string;
          branch_id: string;
          day: string;
          cash_total: number | null;
          bank_total: number | null;
          ewallet_total: number | null;
          credit_total: number | null;
          total: number;
          payment_count: number;
        };
      };
    };
    Functions: Record<string, never>;
    Enums: {
      user_role: UserRole;
      branch_status: BranchStatus;
      curriculum_type: CurriculumType;
      class_status: ClassStatus;
      enrollment_status: EnrollmentStatus;
      enrollment_payment_status: EnrollmentPaymentStatus;
      student_credit_type: StudentCreditType;
      attendance_status: AttendanceStatus;
      payment_method: PaymentMethod;
      payment_status: PaymentStatus;
      commission_status: CommissionStatus;
      expense_category: ExpenseCategory;
      expense_status: ExpenseStatus;
      leave_request_status: LeaveRequestStatus;
      makeup_request_status: MakeupRequestStatus;
      makeup_requested_by: MakeupRequestedBy;
      audit_action: AuditAction;
      expense_approval_action: ExpenseApprovalAction;
      lead_source: LeadSource;
      lead_stage: LeadStage;
      commission_appeal_status: CommissionAppealStatus;
    };
  };
}

// Convenience helpers for callers.
export type Tables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Row'];

export type InsertTables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Insert'];

export type UpdateTables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Update'];

export type Views<T extends keyof Database['public']['Views']> =
  Database['public']['Views'][T]['Row'];
