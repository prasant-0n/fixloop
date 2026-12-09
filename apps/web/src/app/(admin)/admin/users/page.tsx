'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AdminUserRowDto } from '@fixloop/contracts';
import {
  Button,
  DataTable,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Skeleton,
  StatusDot,
  Textarea,
  type DataTableColumn,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { ADMIN_NAV_GROUPS } from '@/lib/workspace-data';

type ModStatus = 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';

const COLUMNS: DataTableColumn<AdminUserRowDto>[] = [
  {
    accessorKey: 'fullName',
    header: 'Account holder',
    cell: ({ row }) => (
      <div>
        <div className="text-[13px] font-medium text-[var(--text-primary)]">
          {row.original.fullName}
        </div>
        <div className="text-xs text-[var(--text-muted)]">{row.original.email}</div>
      </div>
    ),
  },
  {
    accessorKey: 'roles',
    header: 'Roles',
    cell: ({ row }) => (
      <span className="font-mono text-xs text-[var(--text-secondary)]">
        {row.original.roles.join(', ')}
      </span>
    ),
  },
  {
    accessorKey: 'primaryOrganizationCode',
    header: 'Organization / Tech',
    cell: ({ row }) => (
      <span className="font-mono text-xs text-[var(--text-muted)]">
        {[row.original.primaryOrganizationCode, row.original.technicianCode]
          .filter(Boolean)
          .join(' · ') || '—'}
      </span>
    ),
  },
  {
    accessorKey: 'accountStatus',
    header: 'Account status',
    cell: ({ row }) => (
      <StatusDot tone={row.original.accountStatus === 'ACTIVE' ? 'positive' : 'danger'}>
        {row.original.accountStatus}
      </StatusDot>
    ),
  },
];

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserRowDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<AdminUserRowDto | null>(null);
  const [nextStatus, setNextStatus] = useState<ModStatus>('ACTIVE');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{ users: AdminUserRowDto[] }>('/admin/users');
      setUsers(data.users);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to load users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const applyStatus = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      await apiRequest(`/admin/users/${selected.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          accountStatus: nextStatus,
          reason: reason.trim(),
        }),
      });
      toast.success(`Updated ${selected.fullName} status to ${nextStatus}`);
      setSelected(null);
      setReason('');
      await loadUsers();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Status update failed');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = users.filter(
    (u) =>
      u.fullName.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <WorkspaceShell
      title="Users & organization moderation"
      subtitle="Privileged role & status adjustments require a mandatory 10+ character audit reason"
      requiredRoles={['ADMIN', 'SUPER_ADMIN']}
      navGroups={ADMIN_NAV_GROUPS}
    >
      {loading ? (
        <div className="space-y-2.5" aria-hidden="true">
          <Skeleton className="h-10 w-64 rounded-[8px]" />
          <Skeleton className="h-56 w-full rounded-[12px]" />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="max-w-sm">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or email..."
            />
          </div>

          <DataTable
            columns={COLUMNS}
            data={filtered}
            onRowClick={(row) => {
              setSelected(row);
              setNextStatus(
                row.accountStatus === 'SUSPENDED' || row.accountStatus === 'DEACTIVATED'
                  ? row.accountStatus
                  : 'ACTIVE',
              );
              setReason('');
            }}
          />
        </div>
      )}

      <Sheet open={selected !== null} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent>
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle>{selected.fullName}</SheetTitle>
                <SheetDescription>{selected.email}</SheetDescription>
              </SheetHeader>
              <SheetBody className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Account status</Label>
                  <Select
                    value={nextStatus}
                    onValueChange={(val) => setNextStatus(val as ModStatus)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ACTIVE">ACTIVE</SelectItem>
                      <SelectItem value="SUSPENDED">SUSPENDED</SelectItem>
                      <SelectItem value="DEACTIVATED">DEACTIVATED</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="mod-reason">Mandatory audit reason (min 10 chars)</Label>
                  <Textarea
                    id="mod-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Record compliance justification..."
                  />
                </div>
              </SheetBody>
              <SheetFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={submitting}
                  onClick={() => setSelected(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={submitting || reason.trim().length < 10}
                  onClick={() => void applyStatus()}
                >
                  {submitting ? 'Applying...' : 'Apply & log audit'}
                </Button>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
    </WorkspaceShell>
  );
}
