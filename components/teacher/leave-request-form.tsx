'use client';

/**
 * Teacher leave-request submission form (US-T.3).
 *
 * Issue: #21
 */

import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { submitLeaveRequest } from '@/lib/actions/teacher/leave-requests';

type LeaveKind = 'personal' | 'sick' | 'vacation' | 'other';

const KIND_LABEL: Record<LeaveKind, string> = {
  personal: 'Personal',
  sick: 'Sick',
  vacation: 'Vacation',
  other: 'Other',
};

export function LeaveRequestForm({
  teachers,
}: {
  teachers: Array<{ id: string; full_name: string }>;
}) {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [kind, setKind] = useState<LeaveKind | ''>('');
  const [substituteId, setSubstituteId] = useState('');
  const [notes, setNotes] = useState('');
  const [pending, start] = useTransition();

  function onSubmit() {
    const fd = new FormData();
    fd.set('from_date', fromDate);
    fd.set('to_date', toDate);
    fd.set('leave_kind', kind);
    if (substituteId) fd.set('substitute_teacher_id', substituteId);
    fd.set('notes', notes);
    start(async () => {
      const result = await submitLeaveRequest(fd);
      if (result.ok) {
        toast.success(result.message ?? 'Submitted.');
        setFromDate('');
        setToDate('');
        setKind('');
        setSubstituteId('');
        setNotes('');
      } else {
        toast.error(result.error);
      }
    });
  }

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="leave-from">Start date</Label>
          <Input
            id="leave-from"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            disabled={pending}
            required
          />
        </div>
        <div>
          <Label htmlFor="leave-to">End date</Label>
          <Input
            id="leave-to"
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            disabled={pending}
            required
          />
        </div>
      </div>

      <div>
        <Label htmlFor="leave-kind">Category</Label>
        <select
          id="leave-kind"
          value={kind}
          onChange={(e) => setKind(e.target.value as LeaveKind)}
          disabled={pending}
          className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          required
        >
          <option value="">Pick a category…</option>
          {(Object.keys(KIND_LABEL) as LeaveKind[]).map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
        </select>
      </div>

      <div>
        <Label htmlFor="leave-sub">Preferred substitute (optional)</Label>
        <select
          id="leave-sub"
          value={substituteId}
          onChange={(e) => setSubstituteId(e.target.value)}
          disabled={pending}
          className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <option value="">No preference — let manager assign</option>
          {teachers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.full_name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <Label htmlFor="leave-notes">Notes</Label>
        <Textarea
          id="leave-notes"
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={pending}
          placeholder="Short context for the branch manager."
          required
        />
      </div>

      <div className="flex justify-end">
        <Button
          type="button"
          onClick={onSubmit}
          disabled={pending || !fromDate || !toDate || !kind || !notes}
        >
          {pending ? 'Submitting…' : 'Submit request'}
        </Button>
      </div>
    </div>
  );
}
