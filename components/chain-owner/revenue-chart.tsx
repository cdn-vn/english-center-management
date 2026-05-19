'use client';

/**
 * 6-month per-branch revenue comparison chart (issue #18 AC).
 *
 * Receives the monthly view rows already aggregated server-side. Each
 * branch becomes one Bar series; up to 5 distinct chart colours are
 * cycled. Tooltip and legend use the VND compact formatter.
 *
 * Issue: #18
 */

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { formatMonthLabel, formatVnd, formatVndCompact } from '@/lib/format';

const COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
];

export interface MonthlyRow {
  month: string;
  total: number;
  byBranch: Record<string, number>;
}

interface RevenueChartProps {
  months: MonthlyRow[];
  branchNames: Record<string, string>;
}

export function RevenueChart({ months, branchNames }: RevenueChartProps) {
  // Restrict to last 6 months sorted ascending.
  const last6 = months.slice(-6);
  const branchIds = Object.keys(branchNames);

  if (last6.length === 0 || branchIds.length === 0) {
    return (
      <div className="flex h-72 items-center justify-center text-sm text-muted-foreground">
        No revenue recorded in the last 6 months.
      </div>
    );
  }

  const data = last6.map((m) => {
    const row: Record<string, number | string> = {
      label: formatMonthLabel(m.month),
    };
    for (const id of branchIds) {
      row[id] = m.byBranch[id] ?? 0;
    }
    return row;
  });

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 12, right: 16, left: 0, bottom: 0 }}
        >
          <CartesianGrid
            stroke="var(--border)"
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="label"
            stroke="var(--muted-foreground)"
            tick={{ fontSize: 11 }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            stroke="var(--muted-foreground)"
            tickFormatter={(v: number) => formatVndCompact(v)}
            tick={{ fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={70}
          />
          <Tooltip
            cursor={{ fill: 'var(--muted)', opacity: 0.4 }}
            contentStyle={{
              backgroundColor: 'var(--popover)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              fontSize: 12,
            }}
            formatter={(value, _name, item) => [
              formatVnd(Number(value ?? 0)),
              branchNames[String((item as { dataKey?: string }).dataKey ?? '')]
                ?? '',
            ]}
          />
          <Legend
            wrapperStyle={{ fontSize: 12 }}
            formatter={(value: string) => branchNames[value] ?? value}
          />
          {branchIds.map((id, idx) => (
            <Bar
              key={id}
              dataKey={id}
              fill={COLORS[idx % COLORS.length]}
              radius={[4, 4, 0, 0]}
              maxBarSize={32}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
