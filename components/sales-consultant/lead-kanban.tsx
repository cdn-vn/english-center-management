'use client';

/**
 * Lead pipeline kanban — 7 stage columns with native HTML5 drag-and-drop.
 *
 * Why no dnd-kit / react-dnd:
 *   - We want zero extra runtime payload on what is otherwise an RSC-heavy
 *     module (the rest of /sales-consultant ships ~no client JS).
 *   - The interaction is "drag card to column", which the native API handles
 *     cleanly. Keyboard alternative: each card exposes a stage <select>
 *     (rendered on the detail page) so drag is NEVER the only way to move.
 *   - Mobile users get the same <select> via the detail link — drag-only
 *     would violate the gesture-alternative rule from ui-ux-pro-max §2.
 *
 * Issue: #20
 */

import Link from 'next/link';
import { useTransition } from 'react';
import { toast } from 'sonner';
import { Phone, Mail, AlertTriangle } from 'lucide-react';

import { LeadStageBadge } from '@/components/sales-consultant/lead-stage-badge';
import { moveLeadStage } from '@/lib/actions/sales-consultant/leads';
import { cn } from '@/lib/utils';
import { formatDate } from '@/lib/format';
import {
  LEAD_DRAGGABLE_STAGES,
  LEAD_STAGE_LABEL,
  type LeadCard,
} from '@/lib/data/sales-consultant/types';
import type { LeadStage } from '@/lib/types/database';

interface KanbanColumn {
  stage: LeadStage;
  cards: LeadCard[];
}

export function LeadKanban({ columns }: { columns: KanbanColumn[] }) {
  const [pending, start] = useTransition();

  function onDrop(target: LeadStage, ev: React.DragEvent<HTMLDivElement>) {
    ev.preventDefault();
    const id = ev.dataTransfer.getData('text/lead-id');
    if (!id) return;
    const fd = new FormData();
    fd.set('lead_id', id);
    fd.set('to_stage', target);
    start(async () => {
      const res = await moveLeadStage(fd);
      if (res.ok) toast.success(res.message ?? 'Moved.');
      else toast.error(res.error);
    });
  }

  return (
    <div
      className="grid grid-flow-col auto-cols-[18rem] gap-3 overflow-x-auto pb-2"
      role="region"
      aria-label="Lead pipeline"
      aria-busy={pending}
    >
      {columns.map((col) => {
        const droppable = LEAD_DRAGGABLE_STAGES.includes(col.stage);
        return (
          <section
            key={col.stage}
            className="flex h-[calc(100vh-15rem)] min-h-[28rem] flex-col rounded-xl border border-border bg-card"
            aria-label={`${LEAD_STAGE_LABEL[col.stage]} column`}
          >
            <header className="flex items-center justify-between px-3 py-2.5">
              <LeadStageBadge stage={col.stage} />
              <span className="text-xs text-muted-foreground">
                {col.cards.length}
              </span>
            </header>
            <div
              className={cn(
                'flex-1 space-y-2 overflow-y-auto px-2 pb-3',
                droppable && 'rounded-b-xl',
              )}
              onDragOver={(ev) => {
                if (!droppable) return;
                ev.preventDefault();
                ev.dataTransfer.dropEffect = 'move';
              }}
              onDrop={droppable ? (ev) => onDrop(col.stage, ev) : undefined}
            >
              {col.cards.length === 0 ? (
                <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                  No leads in this stage.
                </p>
              ) : (
                col.cards.map((lead) => (
                  <article
                    key={lead.id}
                    draggable
                    onDragStart={(ev) => {
                      ev.dataTransfer.setData('text/lead-id', lead.id);
                      ev.dataTransfer.effectAllowed = 'move';
                    }}
                    className="cursor-grab rounded-lg border border-border bg-background p-3 ring-1 ring-foreground/5 transition hover:border-foreground/20 active:cursor-grabbing"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/sales-consultant/leads/${lead.id}`}
                        className="text-sm font-semibold leading-snug text-foreground hover:underline"
                      >
                        {lead.prospect_name}
                      </Link>
                      {lead.is_stale_30d ? (
                        <AlertTriangle
                          className="size-3.5 shrink-0 text-amber-600"
                          aria-label="No interaction in 30+ days"
                        />
                      ) : null}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      {lead.phone ? (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="size-3" aria-hidden /> {lead.phone}
                        </span>
                      ) : null}
                      {lead.email ? (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="size-3" aria-hidden /> {lead.email}
                        </span>
                      ) : null}
                    </div>
                    {lead.next_follow_up ? (
                      <div className="mt-2 text-xs">
                        <span className="text-muted-foreground">
                          Follow up:{' '}
                        </span>
                        <span className="font-medium text-foreground">
                          {formatDate(lead.next_follow_up)}
                        </span>
                      </div>
                    ) : null}
                  </article>
                ))
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
