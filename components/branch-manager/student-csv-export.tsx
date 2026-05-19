'use client';

/**
 * Client-side CSV export for the branch student list (US-BM.5 AC: Export CSV).
 *
 * Generates a CSV directly in the browser and triggers download. Keeps the
 * server out of the data path because the page already has the rows.
 *
 * Issue: #19
 */

import { Download } from 'lucide-react';

import { Button } from '@/components/ui/button';

export interface CsvStudentRow {
  full_name: string;
  email: string;
  phone: string;
  parent_name: string;
  credit_balance: number;
  active_enrollments: number;
  payment_status: string;
}

function escapeCsv(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function StudentCsvExport({
  rows,
  branchName,
}: {
  rows: CsvStudentRow[];
  branchName: string;
}) {
  function downloadCsv() {
    const header = [
      'Full name',
      'Email',
      'Phone',
      'Parent',
      'Credit balance',
      'Active enrolments',
      'Payment status',
    ];
    const lines = [
      header.join(','),
      ...rows.map((r) =>
        [
          escapeCsv(r.full_name),
          escapeCsv(r.email),
          escapeCsv(r.phone),
          escapeCsv(r.parent_name),
          String(r.credit_balance),
          String(r.active_enrollments),
          escapeCsv(r.payment_status),
        ].join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const today = new Date().toISOString().slice(0, 10);
    const slug = branchName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.href = url;
    a.download = `students_${slug}_${today}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={downloadCsv}
      disabled={rows.length === 0}
    >
      <Download className="size-3.5" aria-hidden /> Export CSV
    </Button>
  );
}
