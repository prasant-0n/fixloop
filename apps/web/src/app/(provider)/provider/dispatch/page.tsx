'use client';

import { useCallback, useEffect, useState } from 'react';
import type { BookingDto, OrganizationDto, OrganizationMemberDto } from '@fixloop/contracts';
import { CalendarClock } from 'lucide-react';
import { Alert, Button, EmptyState, MoneyDisplay, SkeletonSplitPane, StatusDot } from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { PROVIDER_NAV_GROUPS } from '@/lib/workspace-data';

export default function ProviderDispatchBoardPage() {
  const [bookings, setBookings] = useState<BookingDto[]>([]);
  const [members, setMembers] = useState<OrganizationMemberDto[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [assigningTechCode, setAssigningTechCode] = useState<string | null>(null);
  const [conflictAlert, setConflictAlert] = useState<string | null>(null);

  const loadBoard = useCallback(async () => {
    setLoading(true);
    try {
      const [bkgRes, orgRes] = await Promise.all([
        apiRequest<{ bookings: BookingDto[] }>('/bookings'),
        apiRequest<{ organizations: OrganizationDto[] }>('/organizations/mine'),
      ]);
      const orgQueue = bkgRes.bookings.filter((b) => b.organizationId !== null);
      setBookings(orgQueue);
      if (orgQueue.length > 0) {
        setSelectedId((prev) =>
          prev && orgQueue.some((b) => b.id === prev) ? prev : orgQueue[0]!.id,
        );
      } else {
        setSelectedId(null);
      }

      const primaryOrg = orgRes.organizations[0];
      if (primaryOrg) {
        const staffRes = await apiRequest<{ members: OrganizationMemberDto[] }>(
          `/organizations/${primaryOrg.id}/members`,
        );
        setMembers(
          staffRes.members.filter(
            (m) => m.technicianCode !== null && m.technicianKycStatus === 'APPROVED',
          ),
        );
      }
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to load dispatch board');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  const selected = bookings.find((b) => b.id === selectedId) ?? bookings[0] ?? null;

  const assignTechnician = async (technicianCode: string) => {
    if (!selected) return;
    setAssigningTechCode(technicianCode);
    setConflictAlert(null);
    try {
      await apiRequest(`/bookings/${selected.id}/assign-technician`, {
        method: 'POST',
        body: JSON.stringify({ technicianId: technicianCode }),
      });
      toast.success(`Technician ${technicianCode} assigned and booking confirmed`);
      await loadBoard();
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        setConflictAlert(err.message);
      } else {
        toast.error(err instanceof ApiClientError ? err.message : 'Unable to assign technician');
      }
    } finally {
      setAssigningTechCode(null);
    }
  };

  return (
    <WorkspaceShell
      title="Staff dispatch board"
      subtitle="Assign KYC-approved organization technicians with PostgreSQL btree_gist conflict checks"
      requiredRoles={['PROVIDER_MANAGER']}
      navGroups={PROVIDER_NAV_GROUPS}
    >
      {loading ? (
        <SkeletonSplitPane />
      ) : !selected ? (
        <EmptyState
          icon={CalendarClock}
          title="No organization bookings awaiting dispatch"
          description="Organization bookings created from accepted quotes or direct fixed-price requests will appear here."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            {bookings.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedId(item.id);
                  setConflictAlert(null);
                }}
                className={`w-full rounded-[12px] border p-4 text-left transition-colors ${
                  item.id === selected.id
                    ? 'border-[var(--accent-primary)] bg-[var(--bg-surface)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]/40'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="font-medium text-[var(--text-primary)]">{item.code}</span>
                  <StatusDot tone={item.status === 'CONFIRMED' ? 'positive' : 'warning'}>
                    {item.status}
                  </StatusDot>
                </div>
                <p className="mt-1.5 text-sm font-medium text-[var(--text-primary)]">
                  {item.serviceName}
                </p>
                <p className="mt-1 font-mono text-xs text-[var(--text-secondary)]">
                  {item.scheduledDateIst} {item.scheduledStartLocal}–{item.scheduledEndLocal} · PIN{' '}
                  {item.pincodeSnapshot}
                </p>
              </button>
            ))}
          </div>

          <div className="space-y-4 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
              <div>
                <h2 className="text-base font-medium text-[var(--text-primary)]">
                  {selected.code} · {selected.serviceName}
                </h2>
                <p className="mt-1 font-mono text-xs text-[var(--text-secondary)]">
                  {selected.scheduledDateIst} {selected.scheduledStartLocal}–
                  {selected.scheduledEndLocal} IST · PIN {selected.pincodeSnapshot}
                </p>
              </div>
              <MoneyDisplay amount={selected.finalTotalInr} size="md" />
            </div>

            {conflictAlert && <Alert tone="danger">{conflictAlert}</Alert>}

            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Eligible organization specialists ({members.length})
              </p>
              {members.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No KYC-approved technicians are active in your staff directory yet.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)] rounded-[8px] border border-[var(--border-hairline)]">
                  {members.map((tech) => (
                    <div
                      key={tech.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-medium text-[var(--text-primary)]">
                          {tech.fullName ?? tech.email}{' '}
                          <span className="font-mono text-[var(--text-muted)]">
                            ({tech.technicianCode})
                          </span>
                        </p>
                        <p className="font-mono text-[11px] text-[var(--text-muted)]">
                          PINs: {tech.servicePincodes.join(', ') || 'None'}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        disabled={
                          selected.status !== 'PENDING_ACCEPTANCE' ||
                          assigningTechCode === tech.technicianCode
                        }
                        onClick={() => void assignTechnician(tech.technicianCode!)}
                      >
                        {assigningTechCode === tech.technicianCode
                          ? 'Checking slot...'
                          : selected.assignedTechnicianCode === tech.technicianCode
                            ? 'Assigned'
                            : 'Assign technician'}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
