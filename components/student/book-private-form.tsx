'use client';

/**
 * Private-slot booking form. Submits {session_id} to `bookPrivateSlot`.
 *
 * Issue: #22
 */

import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import type { ActionResult } from '@/lib/actions/shared';
import type { PrivateSlotView } from '@/lib/data/student/private-slots';
import { Button } from '@/components/ui/button';

export function BookPrivateForm({
  slots,
  creditBalance,
  action,
}: {
  slots: PrivateSlotView[];
  creditBalance: number;
  action: (form: FormData) => Promise<ActionResult>;
}) {
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<string>('');

  function submit(formData: FormData) {
    startTransition(async () => {
      const res = await action(formData);
      if (res.ok) {
        toast.success(res.message ?? 'Booked.');
        setSelected('');
      } else {
        toast.error(res.error);
      }
    });
  }

  if (slots.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">
        No private-class slots open. Ask your branch manager to enroll you in a
        private class to unlock 1-on-1 booking.
      </div>
    );
  }

  return (
    <form action={submit} className="space-y-4">
      <input type="hidden" name="session_id" value={selected} />
      <ul className="grid gap-2 sm:grid-cols-2">
        {slots.map((s) => {
          const active = s.session_id === selected;
          return (
            <li key={s.session_id}>
              <button
                type="button"
                onClick={() => setSelected(s.session_id)}
                className={[
                  'w-full rounded-xl border p-4 text-left transition-colors',
                  active
                    ? 'border-foreground bg-foreground/[0.04] ring-1 ring-foreground/10'
                    : 'border-border bg-card hover:bg-muted/40',
                ].join(' ')}
              >
                <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {s.session_date}
                </div>
                <div className="mt-1 text-sm font-semibold">
                  {s.class_name}
                </div>
                <div className="text-xs text-muted-foreground">
                  {s.session_time.slice(0, 5)} · {s.duration_minutes}m
                  {s.teacher_name ? ` · ${s.teacher_name}` : ''}
                  {s.room ? ` · Room ${s.room}` : ''}
                </div>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          1 credit per booking · you have{' '}
          <span className="font-semibold text-foreground">{creditBalance}</span>{' '}
          credit{creditBalance === 1 ? '' : 's'}.
        </p>
        <Button
          type="submit"
          disabled={pending || !selected || creditBalance < 1}
        >
          {pending ? 'Booking…' : 'Book selected slot'}
        </Button>
      </div>
    </form>
  );
}
