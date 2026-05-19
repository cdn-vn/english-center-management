'use client';

/**
 * Create-branch dialog (US-CO.5).
 *
 * Issue: #18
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
import { createBranch } from '@/lib/actions/chain-owner/branches';

export function CreateBranchDialog({
  managers,
}: {
  managers: Array<{ id: string; full_name: string; branch_id: string | null }>;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function onSubmit(formData: FormData) {
    setError(null);
    start(async () => {
      const result = await createBranch(formData);
      if (result.ok) {
        toast.success(result.message ?? 'Branch created.');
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
        <Plus className="size-3.5" aria-hidden /> New branch
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Open a new branch</DialogTitle>
          <DialogDescription>
            Inherits curriculum templates and commission rules from the chain
            defaults. A Misa account code is generated automatically.
          </DialogDescription>
        </DialogHeader>
        <form action={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="name">Branch name</Label>
            <Input
              id="name"
              name="name"
              required
              maxLength={255}
              placeholder="EduFlow Saigon 2"
              autoComplete="off"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="address">Address</Label>
              <Input
                id="address"
                name="address"
                maxLength={512}
                placeholder="123 Le Loi, District 1"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                name="phone"
                maxLength={20}
                placeholder="+84 …"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="manager_id">Branch manager</Label>
            <select
              id="manager_id"
              name="manager_id"
              defaultValue=""
              className="h-8 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <option value="">Unassigned</option>
              {managers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name}
                  {m.branch_id ? ' (currently assigned)' : ''}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">
              Default class templates &amp; teacher pool are inherited from
              chain defaults on first enrolment.
            </p>
          </div>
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
              {pending ? 'Creating…' : 'Create branch'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
