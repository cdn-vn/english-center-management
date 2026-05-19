'use client';

/**
 * Single-button daily revenue close form (US-BM.4).
 *
 * The expected per-method totals + grand total are computed server-side
 * and passed in. Manager enters the recorded cash count; submit calls
 * `closeDailyRevenue` which snapshots both numbers into
 * `daily_revenue_close`.
 *
 * Issue: #19
 */

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Lock } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { closeDailyRevenue } from '@/lib/actions/branch-manager/revenue-close';
import { formatVnd } from '@/lib/format';

export function DailyCloseForm({
  closeDate,
  expectedTotal,
}: {
  closeDate: string;
  expectedTotal: number;
}) {
  const [recorded, setRecorded] = useState<string>(String(expectedTotal));
  const [notes, setNotes] = useState('');
  const [pending, start] = useTransition();

  function submit() {
    const fd = new FormData();
    fd.set('close_date', closeDate);
    fd.set('total_recorded', recorded);
    fd.set('notes', notes);
    start(async () => {
      const result = await closeDailyRevenue(fd);
      if (result.ok) {
        toast.success(result.message ?? 'Day closed.');
      } else {
        toast.error(result.error);
      }
    });
  }

  const recordedNum = Number(recorded);
  const validRecorded = Number.isFinite(recordedNum) && recordedNum >= 0;
  const variance = validRecorded ? expectedTotal - recordedNum : 0;
  const hasVariance = variance !== 0 && validRecorded;

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="total_recorded">Total recorded (counted) — VND</Label>
        <Input
          id="total_recorded"
          name="total_recorded"
          type="number"
          inputMode="numeric"
          min={0}
          step={1000}
          required
          value={recorded}
          onChange={(e) => setRecorded(e.target.value)}
          className="tabular-nums"
        />
        <p className="text-xs text-muted-foreground">
          Expected from system: {formatVnd(expectedTotal)}
        </p>
      </div>

      {hasVariance ? (
        <div
          role="status"
          className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
        >
          Discrepancy:{' '}
          <strong className="tabular-nums">
            {variance > 0 ? '-' : '+'}
            {formatVnd(Math.abs(variance))}
          </strong>
          . You can still close — the variance will be flagged for the
          accountant to investigate.
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="notes">Notes (optional)</Label>
        <Textarea
          id="notes"
          name="notes"
          rows={2}
          maxLength={512}
          placeholder="e.g. 2M variance — investigating cash box"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>

      <Button
        type="button"
        size="lg"
        onClick={submit}
        disabled={!validRecorded || pending}
        className="w-full"
      >
        <Lock className="size-4" aria-hidden />
        {pending ? 'Closing…' : 'Close the day'}
      </Button>
      <p className="text-xs text-muted-foreground">
        Closing locks the day&apos;s revenue from further edits. Only the
        chain owner can re-open a closed day.
      </p>
    </div>
  );
}
