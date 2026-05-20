'use client';

/**
 * Void-payment button (US-A.1 24h lock).
 *
 * The button is only rendered when the row's createdAt is < 24h old. The
 * server action enforces the same window using the server (Node) clock — the
 * client check here is just to avoid showing a button that will fail.
 *
 * Issue: #23
 */

import { useSyncExternalStore, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { voidPayment } from '@/lib/actions/accountant/payments';
import { VOID_WINDOW_MS } from '@/lib/constants/finance';

const LOCK_MS = VOID_WINDOW_MS;

// Subscribe to a clock-tick so the button auto-disables when the 24h
// window expires while the page is open. Returns the current epoch ms.
function subscribeNow(cb: () => void): () => void {
  const t = setInterval(cb, 60_000);
  return () => clearInterval(t);
}
function getNow(): number {
  return Date.now();
}
function getServerNow(): number {
  // SSR snapshot: treat as a non-expired clock so the button renders.
  return 0;
}

export function VoidPaymentButton({
  paymentId,
  createdAt,
}: {
  paymentId: string;
  createdAt: string;
}) {
  const [pending, start] = useTransition();
  const now = useSyncExternalStore(subscribeNow, getNow, getServerNow);
  const created = new Date(createdAt).getTime();
  // On the server we report `now=0` -> always-open. On the client we use
  // real wall-clock to disable past the 24h window.
  const open =
    now === 0
    || (Number.isFinite(created) && now - created < LOCK_MS);

  function submit(formData: FormData) {
    start(async () => {
      const res = await voidPayment(formData);
      if (res.ok) toast.success(res.message ?? 'Payment voided.');
      else toast.error(res.error);
    });
  }

  if (!open) {
    return (
      <p className="text-xs text-muted-foreground">
        Edit window closed — payment locked.
      </p>
    );
  }

  return (
    <form action={submit}>
      <input type="hidden" name="payment_id" value={paymentId} />
      <Button
        type="submit"
        size="sm"
        variant="outline"
        disabled={pending}
        className="text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/30"
      >
        {pending ? 'Voiding…' : 'Void payment (within 24h)'}
      </Button>
    </form>
  );
}
