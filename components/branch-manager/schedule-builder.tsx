'use client';

/**
 * Client widget for picking class weekly slots. Renders rows of
 * (weekday, start time, duration) and serialises to a hidden JSON input.
 *
 * Issue: #19
 */

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { WEEKDAY_LABEL } from '@/lib/data/branch-manager/types';

interface Slot {
  day_of_week: number;
  start_time: string;
  duration_minutes: number;
}

export function ScheduleBuilder({
  inputName = 'schedule',
}: {
  inputName?: string;
}) {
  const [slots, setSlots] = useState<Slot[]>([
    { day_of_week: 1, start_time: '18:00', duration_minutes: 90 },
  ]);

  function update(i: number, patch: Partial<Slot>) {
    setSlots((arr) => arr.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));
  }
  function remove(i: number) {
    setSlots((arr) => arr.filter((_, idx) => idx !== i));
  }
  function add() {
    setSlots((arr) => [
      ...arr,
      { day_of_week: 3, start_time: '18:00', duration_minutes: 90 },
    ]);
  }

  return (
    <div className="space-y-2">
      <Label className="text-sm">Weekly schedule</Label>
      <input type="hidden" name={inputName} value={JSON.stringify(slots)} />
      <div className="space-y-2">
        {slots.map((s, i) => (
          <div
            key={i}
            className="grid grid-cols-12 items-center gap-2 rounded-md border border-border bg-card/50 p-2"
          >
            <select
              aria-label={`Day for slot ${i + 1}`}
              value={s.day_of_week}
              onChange={(e) =>
                update(i, { day_of_week: Number(e.target.value) })
              }
              className="col-span-4 h-9 rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {Object.entries(WEEKDAY_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <input
              type="time"
              aria-label={`Start time for slot ${i + 1}`}
              value={s.start_time}
              onChange={(e) => update(i, { start_time: e.target.value })}
              className="col-span-4 h-9 rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
            <input
              type="number"
              min={15}
              max={300}
              step={15}
              aria-label={`Duration in minutes for slot ${i + 1}`}
              value={s.duration_minutes}
              onChange={(e) =>
                update(i, {
                  duration_minutes: Number(e.target.value || 0),
                })
              }
              className="col-span-3 h-9 rounded-md border border-input bg-transparent px-2 text-sm tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="col-span-1 text-muted-foreground hover:text-destructive"
              onClick={() => remove(i)}
              aria-label={`Remove slot ${i + 1}`}
              disabled={slots.length === 1}
            >
              <Trash2 className="size-4" aria-hidden />
            </Button>
          </div>
        ))}
      </div>
      <Button type="button" variant="outline" size="sm" onClick={add}>
        <Plus className="size-3.5" aria-hidden /> Add slot
      </Button>
      <p className="text-xs text-muted-foreground">
        Duration in minutes. The system checks the teacher has no other class
        in the same weekday/time band.
      </p>
    </div>
  );
}
