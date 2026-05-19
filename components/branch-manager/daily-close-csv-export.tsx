/**
 * Download link for the daily-close CSV (US-BM.5 AC: Export CSV).
 *
 * Navigates the browser to the route handler so the file is streamed
 * server-side and PII never lands in the client JS bundle.
 *
 * Issue: #19
 */

import { Download } from 'lucide-react';

import { buttonVariants } from '@/components/ui/button';

export function DailyCloseCsvExport({ isoDate }: { isoDate: string }) {
  const href = `/branch-manager/revenue-close/export?date=${encodeURIComponent(isoDate)}`;
  return (
    <a
      href={href}
      download
      className={buttonVariants({ variant: 'outline', size: 'sm' })}
    >
      <Download className="size-3.5" aria-hidden /> Export CSV
    </a>
  );
}
