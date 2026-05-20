/**
 * /accountant/payments/[id] — detail card + void-within-24h action.
 *
 * Issue: #23
 */

import { notFound } from 'next/navigation';
import Link from 'next/link';

import { requireRole } from '@/lib/auth/require-role';
import { getPaymentDetail } from '@/lib/data/accountant/payments';
import { formatVnd, formatDate } from '@/lib/format';
import { PageHeader } from '@/components/accountant/page-header';
import { VoidPaymentButton } from '@/components/accountant/void-payment-button';
import { PaymentStatusBadge } from '@/components/accountant/status-badges';
import { PAYMENT_METHOD_LABEL } from '@/lib/data/accountant/types';

interface PaymentDetailShape {
  id: string;
  enrollment_id: string;
  amount: number;
  payment_method: 'cash' | 'bank_transfer' | 'ewallet' | 'credit';
  payment_date: string;
  status: 'pending' | 'completed' | 'refunded';
  created_at: string;
  receipt_file: string | null;
  chain_id: string;
  branches: { name: string } | null;
  enrollments: {
    tuition_amount: number;
    payment_status: string;
    students: { first_name: string; last_name: string } | null;
  } | null;
}

export default async function PaymentDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const { session } = await requireRole('accountant');
  const data = (await getPaymentDetail(id)) as unknown as PaymentDetailShape | null;
  if (!data || data.chain_id !== session.chainId) notFound();

  const student = data.enrollments?.students;
  const studentName = student
    ? `${student.first_name} ${student.last_name}`.trim()
    : 'Unknown student';

  return (
    <div>
      <PageHeader
        eyebrow="Payment"
        title={`${formatVnd(data.amount)} · ${studentName}`}
        description={`Logged ${formatDate(data.created_at)} for enrollment ${data.enrollment_id}.`}
        action={
          <Link
            href="/accountant/payments"
            className="text-sm underline text-muted-foreground"
          >
            ← Back to payments
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Card label="Status">
          <PaymentStatusBadge status={data.status} />
        </Card>
        <Card label="Method">
          {PAYMENT_METHOD_LABEL[data.payment_method]}
        </Card>
        <Card label="Payment date">{formatDate(data.payment_date)}</Card>
        <Card label="Branch">{data.branches?.name ?? '—'}</Card>
        <Card label="Tuition (contract)">
          {formatVnd(data.enrollments?.tuition_amount ?? 0)}
        </Card>
        <Card label="Enrollment payment status">
          {data.enrollments?.payment_status ?? '—'}
        </Card>
      </div>

      {data.receipt_file ? (
        <p className="mt-4 text-sm">
          Receipt: <a className="underline" href={data.receipt_file}>view</a>
        </p>
      ) : null}

      {data.status === 'completed' ? (
        <section className="mt-6 rounded-xl border border-amber-200 bg-amber-50/40 p-4 dark:border-amber-900/40 dark:bg-amber-950/20">
          <h2 className="text-sm font-semibold">Edit window</h2>
          <p className="mb-3 text-xs text-muted-foreground">
            Payments can be voided within 24h of the original log time. After
            that you must contact the chain owner.
          </p>
          <VoidPaymentButton
            paymentId={data.id}
            createdAt={data.created_at}
          />
        </section>
      ) : null}
    </div>
  );
}

function Card({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 text-sm font-medium">{children}</div>
    </div>
  );
}
