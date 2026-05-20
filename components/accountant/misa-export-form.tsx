'use client';

/**
 * Misa CSV export form (US-A.5) — calls server action, builds a Blob from
 * the returned CSV body, and triggers a browser download.
 *
 * Issue: #23
 */

import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { generateMisaCsv } from '@/lib/actions/accountant/exports';

export interface MisaBranchOption {
  id: string;
  name: string;
}

function downloadCsv(filename: string, body: string) {
  const blob = new Blob([body], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function MisaExportForm({
  branches,
}: {
  branches: MisaBranchOption[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(formData: FormData) {
    setError(null);
    start(async () => {
      const res = await generateMisaCsv(formData);
      if (res.ok) {
        downloadCsv(res.filename, res.csv);
        toast.success(`Exported ${res.rowCount} rows.`);
      } else {
        setError(res.error);
        toast.error(res.error);
      }
    });
  }

  return (
    <form action={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="branch_id">Branch</Label>
        <select
          id="branch_id"
          name="branch_id"
          required
          defaultValue=""
          className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <option value="" disabled>
            Select a branch…
          </option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="month">Month</Label>
        <Input
          id="month"
          name="month"
          type="month"
          required
          defaultValue={new Date().toISOString().slice(0, 7)}
        />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Include</legend>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="include_tuition"
            value="true"
            defaultChecked
          />
          Tuition payments (account 1000)
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="include_expenses"
            value="true"
            defaultChecked
          />
          Expenses (salary 1200, rent 1300, utilities 1400, other 1500)
        </label>
      </fieldset>
      {error ? (
        <p
          role="alert"
          className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
      <div className="flex justify-end">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? 'Generating…' : 'Generate CSV'}
        </Button>
      </div>
    </form>
  );
}
