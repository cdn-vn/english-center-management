/**
 * Shared types for the revenue dataset. Lives separately so client
 * components can import the row shape without pulling the server-only
 * data module.
 *
 * Issue: #18
 */

export interface BranchRevenueSummary {
  branchId: string;
  branchName: string;
  branchStatus: 'active' | 'inactive';
  mtd: number;
  qtd: number;
  ytd: number;
  group: number;
  privateCls: number;
  ielts: number;
  business: number;
  lastPaymentDate: string | null;
}

export interface MonthlyRevenuePoint {
  month: string;
  total: number;
  byBranch: Record<string, number>;
}
