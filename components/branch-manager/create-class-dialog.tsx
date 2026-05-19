'use client';

/**
 * Create-class dialog (US-BM.1).
 *
 * Issue: #19
 */

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Plus } from 'lucide-react';

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScheduleBuilder } from '@/components/branch-manager/schedule-builder';
import { createClass } from '@/lib/actions/branch-manager/classes';

export function CreateClassDialog({
  teachers,
}: {
  teachers: Array<{ id: string; full_name: string }>;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function onSubmit(formData: FormData) {
    setError(null);
    start(async () => {
      const result = await createClass(formData);
      if (result.ok) {
        toast.success(result.message ?? 'Class created.');
        setOpen(false);
      } else {
        setError(result.error);
        toast.error(result.error);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" />}>
        <Plus className="size-3.5" aria-hidden /> New class
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Create a class</DialogTitle>
          <DialogDescription>
            Group or private. Assign a teacher to activate. Tuition is prepaid
            3–6 months and <strong>non-refundable</strong> — make sure parents
            are informed before enrolment.
          </DialogDescription>
        </DialogHeader>
        <form action={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="name">Class name</Label>
            <Input
              id="name"
              name="name"
              required
              maxLength={255}
              placeholder="Group English A1 – Evening"
              autoComplete="off"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="curriculum_type">Type</Label>
              <select
                id="curriculum_type"
                name="curriculum_type"
                required
                defaultValue="group"
                className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value="group">Group</option>
                <option value="private">Private</option>
                <option value="ielts">IELTS</option>
                <option value="business">Business</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="teacher_id">Teacher</Label>
              <select
                id="teacher_id"
                name="teacher_id"
                defaultValue=""
                className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value="">Unassigned (planning)</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="capacity">Capacity</Label>
              <Input
                id="capacity"
                name="capacity"
                type="number"
                required
                min={1}
                max={500}
                defaultValue={12}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="tuition_per_student">
                Tuition (VND / student)
              </Label>
              <Input
                id="tuition_per_student"
                name="tuition_per_student"
                type="number"
                required
                min={1}
                step={1000}
                defaultValue={2500000}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="start_date">Start date</Label>
              <Input
                id="start_date"
                name="start_date"
                type="date"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="end_date">End date</Label>
              <Input id="end_date" name="end_date" type="date" required />
            </div>
          </div>
          <ScheduleBuilder />
          {error ? (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>
              Cancel
            </DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? 'Creating…' : 'Create class'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
