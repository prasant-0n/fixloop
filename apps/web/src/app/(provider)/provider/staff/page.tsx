'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type {
  OrganizationDto,
  OrganizationInvitationDto,
  OrganizationMemberDto,
} from '@fixloop/contracts';
import { Trash2, UserPlus, Users } from 'lucide-react';
import {
  Alert,
  Button,
  DataTable,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  Label,
  Skeleton,
  StatusDot,
  type DataTableColumn,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { PROVIDER_NAV_GROUPS } from '@/lib/workspace-data';

interface StaffTableRow {
  id: string;
  name: string;
  code: string;
  email: string;
  pins: string;
  state: 'ACTIVE_MEMBER' | 'INVITE_PENDING';
  roleLabel: string;
  isInvitation?: boolean;
}

export default function ProviderStaffPage() {
  const [org, setOrg] = useState<OrganizationDto | null>(null);
  const [members, setMembers] = useState<OrganizationMemberDto[]>([]);
  const [invitations, setInvitations] = useState<OrganizationInvitationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [dispatchedEmail, setDispatchedEmail] = useState<string | null>(null);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    try {
      const orgsData = await apiRequest<{ organizations: OrganizationDto[] }>(
        '/organizations/mine',
      );
      const primary = orgsData.organizations[0] ?? null;
      setOrg(primary);
      if (!primary) {
        setMembers([]);
        setInvitations([]);
        return;
      }
      const staffData = await apiRequest<{
        organization: OrganizationDto;
        members: OrganizationMemberDto[];
        invitations: OrganizationInvitationDto[];
      }>(`/organizations/${primary.id}/staff`);
      setOrg(staffData.organization);
      setMembers(staffData.members);
      setInvitations(staffData.invitations.filter((i) => i.status === 'PENDING'));
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to load staff directory');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  const revokeInvite = useCallback(
    async (invitationId: string) => {
      if (!org) return;
      try {
        await apiRequest(`/organizations/${org.id}/invitations/${invitationId}`, {
          method: 'DELETE',
        });
        toast.success('Pending invitation revoked');
        await loadStaff();
      } catch (err) {
        toast.error(err instanceof ApiClientError ? err.message : 'Unable to revoke invitation');
      }
    },
    [org, loadStaff],
  );

  const rows: StaffTableRow[] = useMemo(() => {
    const activeRows: StaffTableRow[] = members.map((m) => ({
      id: m.id,
      name: m.fullName,
      code: m.technicianCode ?? m.memberRole,
      email: m.email,
      pins: m.servicePincodes.length > 0 ? m.servicePincodes.join(', ') : '—',
      state: 'ACTIVE_MEMBER',
      roleLabel: m.technicianKycStatus
        ? `${m.memberRole} · KYC ${m.technicianKycStatus}`
        : m.memberRole,
    }));

    const inviteRows: StaffTableRow[] = invitations.map((inv) => ({
      id: inv.id,
      name: inv.email,
      code: 'INV-PENDING',
      email: `Expires ${new Date(inv.expiresAt).toLocaleString('en-IN')}`,
      pins: '—',
      state: 'INVITE_PENDING',
      roleLabel: inv.memberRole,
      isInvitation: true,
    }));

    return [...activeRows, ...inviteRows];
  }, [members, invitations]);

  const columns: DataTableColumn<StaffTableRow>[] = useMemo(
    () => [
      {
        accessorKey: 'code',
        header: 'ID / Ref',
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-mono text-xs tabular-nums">
            {row.original.code}
          </span>
        ),
      },
      {
        accessorKey: 'name',
        header: 'Member',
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
        accessorKey: 'roleLabel',
        header: 'Role / KYC',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-[var(--text-secondary)]">
            {row.original.roleLabel}
          </span>
        ),
      },
      {
        accessorKey: 'state',
        header: 'Status',
        cell: ({ row }) => (
          <div className="flex items-center justify-between gap-2">
            {row.original.state === 'ACTIVE_MEMBER' ? (
              <StatusDot tone="positive">Active</StatusDot>
            ) : (
              <StatusDot tone="warning">Invite pending</StatusDot>
            )}
            {row.original.isInvitation && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Revoke invitation"
                onClick={() => void revokeInvite(row.original.id)}
              >
                <Trash2 className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
              </Button>
            )}
          </div>
        ),
      },
    ],
    [revokeInvite],
  );

  const createInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!org) return;
    setSending(true);
    try {
      await apiRequest(`/organizations/${org.id}/invitations`, {
        method: 'POST',
        body: JSON.stringify({ email: inviteEmail, memberRole: 'TECHNICIAN' }),
      });
      setDispatchedEmail(inviteEmail);
      setInviteEmail('');
      await loadStaff();
      toast.success('Single-use technician invitation dispatched via email');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to send invitation');
    } finally {
      setSending(false);
    }
  };

  return (
    <WorkspaceShell
      title="Staff directory & invitations"
      subtitle={
        org
          ? `Organization-scoped technician roster (${org.code}) and single-use invite tokens`
          : 'Organization-scoped technician roster and single-use invite tokens'
      }
      requiredRoles={['PROVIDER_MANAGER']}
      navGroups={PROVIDER_NAV_GROUPS}
      headerMeta={
        org ? (
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setDispatchedEmail(null);
              setInviteOpen(true);
            }}
          >
            <UserPlus className="h-4 w-4" strokeWidth={1.5} />
            Invite technician
          </Button>
        ) : null
      }
    >
      {loading ? (
        <div className="space-y-2.5" aria-hidden="true">
          <Skeleton className="h-12 w-full rounded-[8px]" />
          <Skeleton className="h-44 w-full rounded-[12px]" />
        </div>
      ) : !org ? (
        <EmptyState
          icon={Users}
          title="No provider organization found"
          description="Create your business entity in Business KYC first before inviting technicians."
          action={
            <Button asChild size="sm">
              <Link href="/provider/onboarding">Setup organization</Link>
            </Button>
          }
        />
      ) : (
        <DataTable columns={columns} data={rows} />
      )}

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite technician to {org?.legalName ?? 'organization'}</DialogTitle>
            <DialogDescription>
              Dispatches a 24-hour single-use email token scoped strictly to {org?.code}.
            </DialogDescription>
          </DialogHeader>

          {dispatchedEmail ? (
            <div className="mt-4 space-y-4">
              <Alert tone="positive">
                Single-use invitation email sent to {dispatchedEmail}. In local development, open
                Mailpit at port 8025 to retrieve the accept link.
              </Alert>
              <Button type="button" className="w-full" onClick={() => setInviteOpen(false)}>
                Done
              </Button>
            </div>
          ) : (
            <form onSubmit={(e) => void createInvite(e)} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="inv-email">Technician work email</Label>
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
                <Button
                  type="button"
                  variant="outline"
                  disabled={sending}
                  onClick={() => setInviteOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={sending}>
                  {sending ? 'Sending email...' : 'Send invitation'}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </WorkspaceShell>
  );
}
