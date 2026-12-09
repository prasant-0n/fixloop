'use client';

import { useCallback, useEffect, useState } from 'react';
import type { DeclineReasonCode, TechnicianOpportunityDto } from '@fixloop/contracts';
import { Download, Inbox, Lock, MapPin } from 'lucide-react';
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
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SkeletonSplitPane,
  StatusDot,
  Textarea,
  type DataTableColumn,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest, downloadProtectedFile } from '@/lib/api-client';
import { TECHNICIAN_NAV_GROUPS } from '@/lib/workspace-data';

const COLUMNS: DataTableColumn<TechnicianOpportunityDto>[] = [
  {
    accessorKey: 'requestCode',
    header: 'Lead',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs font-medium tabular-nums">
        {row.original.requestCode}
      </span>
    ),
  },
  {
    accessorKey: 'title',
    header: 'Fault & masked locality',
    cell: ({ row }) => (
      <div>
        <div className="text-[13px] font-medium text-[var(--text-primary)]">
          {row.original.title}
        </div>
        <div className="font-mono text-xs text-[var(--text-muted)]">
          {row.original.maskedLocality}
        </div>
      </div>
    ),
  },
  {
    accessorKey: 'preferredDateIst',
    header: 'IST window',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-secondary)]">
        {row.original.preferredDateIst} {row.original.preferredStartLocal}–
        {row.original.preferredEndLocal}
      </span>
    ),
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => (
      <StatusDot
        tone={
          row.original.status === 'OFFERED'
            ? 'accent'
            : row.original.status === 'DECLINED'
              ? 'danger'
              : 'positive'
        }
      >
        {row.original.status}
      </StatusDot>
    ),
  },
];

export default function TechnicianOpportunitiesPage() {
  const [opportunities, setOpportunities] = useState<TechnicianOpportunityDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [reasonCode, setReasonCode] = useState<DeclineReasonCode>('OPPORTUNITY_DECLINED_CAPACITY');
  const [declineNotes, setDeclineNotes] = useState('');
  const [declining, setDeclining] = useState(false);

  const loadOpportunities = useCallback(async () => {
    setLoading(true);
    try {
      await apiRequest('/technicians/me');
      const data = await apiRequest<{ opportunities: TechnicianOpportunityDto[] }>(
        '/technicians/me/opportunities',
      );
      setOpportunities(data.opportunities);
      if (data.opportunities.length > 0) {
        setSelectedId((prev) =>
          prev && data.opportunities.some((o) => o.candidateId === prev)
            ? prev
            : data.opportunities[0]!.candidateId,
        );
      } else {
        setSelectedId(null);
      }
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to load opportunities');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOpportunities();
  }, [loadOpportunities]);

  const selected =
    opportunities.find((item) => item.candidateId === selectedId) ?? opportunities[0] ?? null;

  const activeCount = opportunities.filter(
    (o) => o.status === 'OFFERED' || o.status === 'QUOTED',
  ).length;

  const submitDecline = async () => {
    if (!selected) return;
    setDeclining(true);
    try {
      await apiRequest(`/technicians/me/opportunities/${selected.candidateId}/decline`, {
        method: 'POST',
        body: JSON.stringify({
          reasonCode,
          notes: declineNotes.trim() || undefined,
        }),
      });
      toast.success(`Opportunity ${selected.requestCode} declined`);
      setDeclineOpen(false);
      setDeclineNotes('');
      await loadOpportunities();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to decline opportunity');
    } finally {
      setDeclining(false);
    }
  };

  return (
    <WorkspaceShell
      title="Matched opportunities"
      subtitle="PIN-scoped repair leads with street addresses masked until quote acceptance"
      requiredRoles={['TECHNICIAN']}
      navGroups={TECHNICIAN_NAV_GROUPS}
      headerMeta={
        <StatusDot tone={activeCount >= 10 ? 'danger' : 'accent'}>
          Active leads: {activeCount} / 10
        </StatusDot>
      }
    >
      {loading ? (
        <SkeletonSplitPane />
      ) : !selected ? (
        <EmptyState
          icon={Inbox}
          title="No matched opportunities right now"
          description="Approved KYC status, active trade skills, matching PIN coverage, and open IST slots are required to receive customer leads."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <Alert tone="neutral">
              <div className="flex items-center gap-2 text-xs">
                <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
                <span>
                  Customer phone and residential street lines remain redacted until a customer
                  confirms your quotation.
                </span>
              </div>
            </Alert>

            <DataTable
              columns={COLUMNS}
              data={opportunities}
              onRowClick={(row) => setSelectedId(row.candidateId)}
              isRowSelected={(row) => row.candidateId === selected.candidateId}
            />
          </div>

          <aside className="lg:col-span-5">
            <div className="sticky top-20 space-y-5 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <div className="border-b border-[var(--border-hairline)] pb-4">
                <div className="flex items-center justify-between font-mono text-xs text-[var(--text-muted)]">
                  <span>{selected.requestCode}</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" strokeWidth={1.5} />
                    PIN {selected.pincode}
                  </span>
                </div>
                <h2 className="mt-1.5 text-sm font-medium text-[var(--text-primary)]">
                  {selected.title}
                </h2>
                <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                  {selected.description}
                </p>
              </div>

              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[var(--text-muted)]">Locality</dt>
                  <dd className="text-[var(--text-primary)]">{selected.maskedLocality}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-muted)]">Preferred IST window</dt>
                  <dd className="font-mono tabular-nums text-[var(--text-primary)]">
                    {selected.preferredDateIst} {selected.preferredStartLocal}–
                    {selected.preferredEndLocal}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-muted)]">Service</dt>
                  <dd className="text-[var(--text-primary)]">{selected.serviceName}</dd>
                </div>
              </dl>

              {selected.attachments.length > 0 && (
                <div className="border-t border-[var(--border-hairline)] pt-4">
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    Diagnostic photos ({selected.attachments.length})
                  </p>
                  <div className="mt-2 space-y-1.5">
                    {selected.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between rounded-[6px] border border-[var(--border-hairline)] px-3 py-2 text-xs"
                      >
                        <span className="truncate font-mono text-[var(--text-secondary)]">
                          {att.originalFilename}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Download ${att.originalFilename}`}
                          onClick={() =>
                            void downloadProtectedFile(
                              att.downloadPath,
                              att.originalFilename,
                            ).catch(() => toast.error('Unable to download photo'))
                          }
                        >
                          <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selected.status === 'OFFERED' && (
                <div className="flex flex-wrap justify-between gap-2 border-t border-[var(--border-hairline)] pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setDeclineOpen(true)}
                  >
                    Decline lead
                  </Button>
                  <StatusDot tone="accent">Quoting unlocks in Phase 7</StatusDot>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      <Dialog open={declineOpen} onOpenChange={setDeclineOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Decline opportunity {selected?.requestCode}</DialogTitle>
            <DialogDescription>
              Select a structured reason code to free capacity for alternate technicians.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label>Structured reason</Label>
              <Select
                value={reasonCode}
                onValueChange={(v) => setReasonCode(v as DeclineReasonCode)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="OPPORTUNITY_DECLINED_CAPACITY">
                    OPPORTUNITY_DECLINED_CAPACITY
                  </SelectItem>
                  <SelectItem value="OPPORTUNITY_DECLINED_DISTANCE">
                    OPPORTUNITY_DECLINED_DISTANCE
                  </SelectItem>
                  <SelectItem value="OPPORTUNITY_DECLINED_SCOPE">
                    OPPORTUNITY_DECLINED_SCOPE
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="decline-notes">Note (optional)</Label>
              <Textarea
                id="decline-notes"
                value={declineNotes}
                onChange={(e) => setDeclineNotes(e.target.value)}
                placeholder="Optional note for ops analytics..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={declining}
                onClick={() => setDeclineOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={declining}
                onClick={() => void submitDecline()}
              >
                {declining ? 'Declining...' : 'Confirm decline'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </WorkspaceShell>
  );
}
