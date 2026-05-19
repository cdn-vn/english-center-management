'use client';

/**
 * Per-session attendance + score + comment form (US-T.2).
 *
 * Each roster row is one self-contained block of inputs. The teacher
 * picks present / absent / excused, optionally adds a 1–10 score and a
 * <=255 char comment. Excused requires a reason category.
 *
 * Once a row exists in `attendance` we render it locked. The page parent
 * decides whether the whole session is locked (>24h) and renders this
 * component in read-only mode.
 *
 * Issue: #21
 */

import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { submitAttendance } from '@/lib/actions/teacher/attendance';
import type { RosterEntry } from '@/lib/data/teacher/sessions';

type Status = 'present' | 'absent' | 'excused';
type ExcusedReason = 'illness' | 'personal' | 'other';

interface RowState {
  status: Status | '';
  score: string;
  comment: string;
  reason: ExcusedReason | '';
}

const REASON_LABEL: Record<ExcusedReason, string> = {
  illness: 'Illness',
  personal: 'Personal',
  other: 'Other',
};

const COMMENT_MAX = 255;

export function AttendanceForm({
  sessionId,
  roster,
  readOnly,
}: {
  sessionId: string;
  roster: RosterEntry[];
  readOnly: boolean;
}) {
  const initial: Record<string, RowState> = {};
  for (const r of roster) {
    initial[r.enrollment_id] = {
      status: '',
      score: '',
      comment: '',
      reason: '',
    };
  }
  const [state, setState] = useState<Record<string, RowState>>(initial);
  const [pending, start] = useTransition();

  function update(eId: string, patch: Partial<RowState>) {
    setState((s) => ({ ...s, [eId]: { ...s[eId], ...patch } }));
  }

  function onSubmit() {
    const fd = new FormData();
    fd.set('session_id', sessionId);
    for (const r of roster) {
      if (r.existing) continue;
      const row = state[r.enrollment_id];
      if (!row.status) continue;
      fd.set(`status[${r.enrollment_id}]`, row.status);
      if (row.score) fd.set(`score[${r.enrollment_id}]`, row.score);
      if (row.comment) fd.set(`comment[${r.enrollment_id}]`, row.comment);
      if (row.status === 'excused' && row.reason) {
        fd.set(`reason[${r.enrollment_id}]`, row.reason);
      }
    }
    start(async () => {
      const result = await submitAttendance(fd);
      if (result.ok) toast.success(result.message ?? 'Saved.');
      else toast.error(result.error);
    });
  }

  const editableCount = roster.filter((r) => !r.existing).length;

  return (
    <div className="space-y-4">
      <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
        Absent entries automatically add a make-up credit to the student via
        the database trigger. Make-up sessions are deducted from{' '}
        <strong>credits</strong> — not money. The 24-hour edit window applies
        per session; after that, only a branch-manager audit correction can
        change the row.
      </p>

      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
        {roster.map((r) => (
          <RosterRow
            key={r.enrollment_id}
            entry={r}
            state={state[r.enrollment_id]}
            disabled={readOnly || pending || Boolean(r.existing)}
            onChange={(patch) => update(r.enrollment_id, patch)}
          />
        ))}
      </ul>

      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          {editableCount === 0
            ? 'All roster entries are locked.'
            : `${editableCount} student${editableCount === 1 ? '' : 's'} awaiting an entry.`}
        </p>
        <Button
          type="button"
          onClick={onSubmit}
          disabled={readOnly || pending || editableCount === 0}
        >
          {pending ? 'Saving…' : 'Submit attendance'}
        </Button>
      </div>
    </div>
  );
}

function RosterRow({
  entry,
  state,
  disabled,
  onChange,
}: {
  entry: RosterEntry;
  state: RowState;
  disabled: boolean;
  onChange: (patch: Partial<RowState>) => void;
}) {
  const locked = Boolean(entry.existing);
  return (
    <li className="grid gap-3 px-3 py-3 sm:grid-cols-[1fr_320px]">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">{entry.full_name}</span>
          {locked ? (
            <Badge variant="outline" className="text-[10px]">
              Locked
            </Badge>
          ) : null}
        </div>
        {locked ? (
          <div className="text-xs text-muted-foreground">
            Recorded as{' '}
            <span className="font-medium">{entry.existing?.status}</span>
            {typeof entry.existing?.feedback_score === 'number' ? (
              <> · Score {entry.existing.feedback_score}</>
            ) : null}
            {entry.existing?.feedback_comment ? (
              <div className="mt-1 italic">
                “{entry.existing.feedback_comment}”
              </div>
            ) : null}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Choose a status. Score 1–10 and comment are optional unless
            excused, which requires a reason.
          </p>
        )}
      </div>

      <div className="space-y-2">
        {locked ? null : (
          <>
            <div className="flex flex-wrap gap-1.5">
              {(['present', 'absent', 'excused'] as Status[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onChange({ status: s })}
                  disabled={disabled}
                  className={
                    state.status === s
                      ? 'rounded-md border border-foreground bg-foreground px-2 py-1 text-xs font-medium text-background'
                      : 'rounded-md border border-border bg-transparent px-2 py-1 text-xs hover:bg-muted'
                  }
                >
                  {labelForStatus(s)}
                </button>
              ))}
            </div>
            {state.status === 'excused' ? (
              <div className="space-y-1">
                <Label
                  htmlFor={`reason-${entry.enrollment_id}`}
                  className="text-[11px] uppercase tracking-wider text-muted-foreground"
                >
                  Reason (required)
                </Label>
                <select
                  id={`reason-${entry.enrollment_id}`}
                  value={state.reason}
                  onChange={(e) =>
                    onChange({ reason: e.target.value as RowState['reason'] })
                  }
                  className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  disabled={disabled}
                >
                  <option value="">Pick a reason…</option>
                  {(Object.keys(REASON_LABEL) as Array<keyof typeof REASON_LABEL>).map((k) => (
                    <option key={k} value={k}>
                      {REASON_LABEL[k]}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div className="grid grid-cols-[80px_1fr] gap-2">
              <div>
                <Label
                  htmlFor={`score-${entry.enrollment_id}`}
                  className="text-[11px] uppercase tracking-wider text-muted-foreground"
                >
                  Score
                </Label>
                <Input
                  id={`score-${entry.enrollment_id}`}
                  type="number"
                  min={1}
                  max={10}
                  value={state.score}
                  onChange={(e) => onChange({ score: e.target.value })}
                  disabled={disabled}
                  className="h-9"
                />
              </div>
              <div>
                <Label
                  htmlFor={`comment-${entry.enrollment_id}`}
                  className="text-[11px] uppercase tracking-wider text-muted-foreground"
                >
                  Comment ({COMMENT_MAX} max)
                </Label>
                <Textarea
                  id={`comment-${entry.enrollment_id}`}
                  value={state.comment}
                  onChange={(e) =>
                    onChange({
                      comment: e.target.value.slice(0, COMMENT_MAX),
                    })
                  }
                  rows={1}
                  disabled={disabled}
                  className="min-h-9"
                />
              </div>
            </div>
          </>
        )}
      </div>
    </li>
  );
}

function labelForStatus(s: Status): string {
  switch (s) {
    case 'present':
      return 'Present';
    case 'absent':
      return 'Absent';
    case 'excused':
      return 'Excused';
    default:
      return s;
  }
}
