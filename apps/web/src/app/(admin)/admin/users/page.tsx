'use client';

import { useState } from 'react';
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
  StatusDot,
  Textarea,
  type DataTableColumn,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ADMIN_NAV_GROUPS } from '@/lib/workspace-data';

interface UserModerationRow {
  id: string;
  name: string;
  email: string;
  roles: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
  orgCode: string;
}

const INITIAL_USERS: UserModerationRow[] = [
  {
    id: 'u1',
    name: 'Ananya Nair',
    email: 'ananya.nair@example.in',
    roles: 'CUSTOMER',
    status: 'ACTIVE',
    orgCode: '—',
  },
  {
    id: 'u2',
    name: 'Karthik R.',
    email: 'karthik.r@coolcare.in',
    roles: 'TECHNICIAN',
    status: 'ACTIVE',
    orgCode: 'ORG-104',
  },
  {
    id: 'u3',
    name: 'Raghavendra S.',
    email: 'raghavendra@coolcare.in',
    roles: 'PROVIDER_MANAGER',
    status: 'ACTIVE',
    orgCode: 'ORG-104',
  },
];

const COLUMNS: DataTableColumn<UserModerationRow>[] = [
  {
    accessorKey: 'name',
    header: 'Account holder',
    cell: ({ row }) => (
      <div>
        <div className="text-[13px] font-medium text-[var(--text-primary)]">
          {row.original.name}
        </div>
        <div className="text-xs text-[var(--text-muted)]">{row.original.email}</div>
      </div>
    ),
  },
  {
    accessorKey: 'roles',
    header: 'Roles',
    cell: ({ row }) => (
      <span className="font-mono text-xs text-[var(--text-secondary)]">{row.original.roles}</span>
    ),
  },
  {
    accessorKey: 'orgCode',
    header: 'Organization',
    cell: ({ row }) => (
      <span className="font-mono text-xs text-[var(--text-muted)]">{row.original.orgCode}</span>
    ),
  },
  {
    accessorKey: 'status',
    header: 'Account status',
    cell: ({ row }) => (
      <StatusDot tone={row.original.status === 'ACTIVE' ? 'positive' : 'danger'}>
        {row.original.status}
      </StatusDot>
    ),
  },
];

export default function AdminUsersPage() {
  const [users, setUsers] = useState(INITIAL_USERS);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<UserModerationRow | null>(null);
  const [nextStatus, setNextStatus] = useState<UserModerationRow['status']>('ACTIVE');
  const [reason, setReason] = useState('');

  const filtered = users.filter(
    (u) =>
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <WorkspaceShell
      title="Users & organization moderation"
      subtitle="Privileged role & status adjustments require a mandatory 10+ character audit reason"
      requiredRoles={['ADMIN', 'SUPER_ADMIN']}
      navGroups={ADMIN_NAV_GROUPS}
    >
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
            setNextStatus(row.status);
            setReason('');
          }}
        />
      </div>

      <Sheet open={selected !== null} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent>
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle>{selected.name}</SheetTitle>
                <SheetDescription>{selected.email}</SheetDescription>
              </SheetHeader>
              <SheetBody className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Account status</Label>
                  <Select
                    value={nextStatus}
                    onValueChange={(val) => setNextStatus(val as UserModerationRow['status'])}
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
                <Button type="button" variant="outline" onClick={() => setSelected(null)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={reason.trim().length < 10}
                  onClick={() => {
                    setUsers((prev) =>
                      prev.map((u) => (u.id === selected.id ? { ...u, status: nextStatus } : u)),
                    );
                    toast.success(`Updated ${selected.name} status to ${nextStatus}`);
                    setSelected(null);
                  }}
                >
                  Apply & log audit
                </Button>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
    </WorkspaceShell>
  );
}
