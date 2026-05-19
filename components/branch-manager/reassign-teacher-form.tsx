'use client';

/**
 * Inline form to reassign a teacher for an existing class (US-BM.1 AC
 * "drag-and-drop schedule board allows quick re-assignment"). We render
 * this as a click-to-edit dropdown — equivalent semantic for v1.
 *
 * Issue: #19
 */

import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { reassignClassTeacher } from '@/lib/actions/branch-manager/classes';

export function ReassignTeacherForm({
  classId,
  currentTeacherId,
  teachers,
}: {
  classId: string;
  currentTeacherId: string | null;
  teachers: Array<{ id: string; full_name: string }>;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [selected, setSelected] = useState<string>(currentTeacherId ?? '');

  function submit() {
    const fd = new FormData();
    fd.set('class_id', classId);
    fd.set('teacher_id', selected);
    start(async () => {
      const result = await reassignClassTeacher(fd);
      if (result.ok) {
        toast.success(result.message ?? 'Teacher updated.');
        setOpen(false);
      } else {
        toast.error(result.error);
      }
    });
  }

  if (!open) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
      >
        Change teacher
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <select
        aria-label={`Reassign teacher for class`}
        value={selected}
        onChange={(e) => setSelected(e.target.value)}
        className="h-8 rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <option value="">Unassigned</option>
        {teachers.map((t) => (
          <option key={t.id} value={t.id}>
            {t.full_name}
          </option>
        ))}
      </select>
      <Button type="button" size="sm" onClick={submit} disabled={pending}>
        {pending ? '…' : 'Save'}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        onClick={() => {
          setOpen(false);
          setSelected(currentTeacherId ?? '');
        }}
      >
        Cancel
      </Button>
    </div>
  );
}
