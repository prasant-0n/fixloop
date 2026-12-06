'use client';

import { useState } from 'react';
import { Copy, UserPlus } from 'lucide-react';
import {
  Alert,
  Button,
  DataTable,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  StatusDot,
  type DataTableColumn,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { PROVIDER_NAV_GROUPS } from '@/lib/workspace-data';

interface StaffRow {
  id: string;
  name: string;
  code: string;
  email: string;
  pins: string;
  kycState: 'VERIFIED' | 'INVITE_PENDING';
  todayLoad: string;
}

const INITIAL_STAFF: StaffRow[] = [
  {
    id: 't1',
    name: 'Karthik R.',
    code: 'TECH-318',
    email: 'karthik.r@coolcare.in',
    pins: '560034, 560038',
    kycState: 'VERIFIED',
    todayLoad: '2 / 4 slots',
  },
  {
    id: 't2',
    name: 'Suresh M.',
    code: 'TECH-322',
    email: 'suresh.m@coolcare.in',
    pins: '560038, 560102',
    kycState: 'VERIFIED',
    todayLoad: '3 / 4 slots',
  },
  {
    id: 't3',
    name: 'Deepak V.',
    code: 'TECH-329',
    email: 'deepak.v@coolcare.in',
    pins: '560034, 560095',
    kycState: 'VERIFIED',
    todayLoad: '1 / 4 slots',
  },
  {
    id: 't4',
    name: 'Manoj K.',
    code: 'INV-941',
    email: 'manoj.k@coolcare.in',
    pins: '560034',
    kycState: 'INVITE_PENDING',
    todayLoad: 'Pending accept',
  },
];

const COLUMNS: DataTableColumn<StaffRow>[] = [
  {
    accessorKey: 'code',
    header: 'ID',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs tabular-nums">{row.original.code}</span>
    ),
  },
  {
    accessorKey: 'name',
    header: 'Technician',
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
    accessorKey: 'pins',
    header: 'Assigned PINs',
    cell: ({ row }) => (
      <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
        {row.original.pins}
      </span>
    ),
  },
  {
    accessorKey: 'todayLoad',
    header: 'IST Load',
    cell: ({ row }) => (
      <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
        {row.original.todayLoad}
      </span>
    ),
  },
  {
    accessorKey: 'kycState',
    header: 'Status',
    cell: ({ row }) =>
      row.original.kycState === 'VERIFIED' ? (
        <StatusDot tone="positive">Verified active</StatusDot>
      ) : (
        <StatusDot tone="warning">Invite pending</StatusDot>
      ),
  },
];

export default function ProviderStaffPage() {
  const [staff, setStaff] = useState(INITIAL_STAFF);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);

  const createInvite = (e: React.FormEvent) => {
    e.preventDefault();
    const token = `INV-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const link = `/invite/${token}`;
    setStaff((prev) => [
      ...prev,
      {
        id: `t-${Date.now()}`,
        name: inviteName,
        code: token,
        email: inviteEmail,
        pins: '560034',
        kycState: 'INVITE_PENDING',
        todayLoad: 'Invite sent',
      },
    ]);
    setGeneratedLink(link);
    toast.success('Single-use technician invitation generated');
  };

  return (
    <WorkspaceShell
      title="Staff directory & invitations"
      subtitle="Organization-scoped technician roster (`ORG-104`) and single-use invite links"
      requiredRoles={['PROVIDER_MANAGER']}
      navGroups={PROVIDER_NAV_GROUPS}
      headerMeta={
        <Button
          type="button"
          size="sm"
          onClick={() => {
            setGeneratedLink(null);
            setInviteOpen(true);
          }}
        >
          <UserPlus className="h-4 w-4" strokeWidth={1.5} />
          Invite technician
        </Button>
      }
    >
      <DataTable columns={COLUMNS} data={staff} />

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite technician to CoolCare Workshop</DialogTitle>
            <DialogDescription>
              Generates a 24-hour single-use link scoped strictly to ORG-104.
            </DialogDescription>
          </DialogHeader>

          {generatedLink ? (
            <div className="mt-4 space-y-4">
              <Alert tone="positive">Single-use invitation ready for {inviteEmail}</Alert>
              <div className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 font-mono text-xs">
                <span className="truncate">{generatedLink}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard?.writeText(generatedLink);
                    toast.success('Invitation path copied');
                  }}
                >
                  <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Copy
                </Button>
              </div>
              <Button type="button" className="w-full" onClick={() => setInviteOpen(false)}>
                Done
              </Button>
            </div>
          ) : (
            <form onSubmit={createInvite} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="inv-name">Technician full name</Label>
                <Input
                  id="inv-name"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Ramesh Kumar"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inv-email">Work email</Label>
                <Input
                  id="inv-email"
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="ramesh@coolcare.in"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setInviteOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit">Generate invite link</Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </WorkspaceShell>
  );
}
