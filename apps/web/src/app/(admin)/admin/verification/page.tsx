'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AdminKycQueueItemDto, KycDecision } from '@fixloop/contracts';
import { Download, ShieldCheck } from 'lucide-react';
import {
  Button,
  Checkbox,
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
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest, downloadProtectedFile } from '@/lib/api-client';
import { ADMIN_NAV_GROUPS } from '@/lib/workspace-data';

export default function AdminVerificationQueuePage() {
  const [queue, setQueue] = useState<AdminKycQueueItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [decisionOpen, setDecisionOpen] = useState<null | KycDecision>(null);
  const [reasonCode, setReasonCode] = useState('TRADE_CERT_UNREADABLE');
  const [auditNote, setAuditNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{ items: AdminKycQueueItemDto[] }>('/admin/verification/queue');
      setQueue(data.items);
      if (data.items.length > 0) {
        setSelectedId((prev) =>
          prev && data.items.some((item) => item.entityId === prev)
            ? prev
            : data.items[0]!.entityId,
        );
      } else {
        setSelectedId(null);
      }
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to load KYC queue');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const selected = queue.find((item) => item.entityId === selectedId) ?? queue[0] ?? null;
  const allDocsChecked =
    selected !== null &&
    selected.documents.length > 0 &&
    selected.documents.every((doc) => checks[`${selected.entityId}-${doc.id}`]);

  const submitDecision = async () => {
    if (!decisionOpen || !selected) return;
    setSubmitting(true);
    try {
      const endpoint =
        selected.entityType === 'TECHNICIAN'
          ? `/admin/verification/technicians/${selected.entityId}/decision`
          : `/admin/verification/organizations/${selected.entityId}/decision`;

      await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          decision: decisionOpen,
          ...(decisionOpen !== 'APPROVED' ? { reasonCode } : {}),
          notes: auditNote.trim(),
        }),
      });

      toast.success(`KYC decision recorded (${decisionOpen}) with audit log`);
      setDecisionOpen(null);
      setAuditNote('');
      await loadQueue();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to record KYC decision');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <WorkspaceShell
      title="KYC verification queue"
      subtitle="Split-pane applicant inspection and mandatory-reason approval workflow"
      requiredRoles={['ADMIN', 'SUPER_ADMIN', 'MODERATOR']}
      navGroups={ADMIN_NAV_GROUPS}
    >
      {loading ? (
        <SkeletonSplitPane />
      ) : !selected ? (
        <EmptyState
          icon={ShieldCheck}
          title="KYC verification queue is empty"
          description="Submitted technician and organization verification dossiers appear here for review."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Queue */}
          <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] lg:col-span-5">
            {queue.map((item) => {
              const active = item.entityId === selected.entityId;
              return (
                <button
                  key={`${item.entityType}-${item.entityId}`}
                  type="button"
                  onClick={() => setSelectedId(item.entityId)}
                  className={`flex w-full items-start justify-between gap-3 px-4 py-4 text-left transition-colors ${
                    active ? 'bg-[var(--accent-subtle)]/70' : 'hover:bg-[var(--bg-subtle)]/40'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2 font-mono text-xs">
                      <span className="font-medium text-[var(--text-primary)]">{item.code}</span>
                      <span className="text-[var(--text-muted)]">
                        {item.submittedAt
                          ? new Date(item.submittedAt).toLocaleDateString('en-IN')
                          : ''}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                      {item.entityName}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {item.entityType === 'ORGANIZATION' ? 'Provider organization' : 'Technician'}{' '}
                      · {item.cityPins}
                    </p>
                  </div>
                  <StatusDot
                    tone={
                      item.kycStatus === 'APPROVED'
                        ? 'positive'
                        : item.kycStatus === 'REJECTED'
                          ? 'danger'
                          : 'warning'
                    }
                  >
                    {item.kycStatus}
                  </StatusDot>
                </button>
              );
            })}
          </div>

          {/* Right Inspection Panel */}
          <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-7">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
              <div>
                <span className="font-mono text-xs text-[var(--text-muted)]">
                  {selected.code} · {selected.entityType}
                </span>
                <h2 className="mt-1 text-lg font-medium text-[var(--text-primary)]">
                  {selected.entityName}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">{selected.cityPins}</p>
              </div>
              <StatusDot
                tone={
                  selected.kycStatus === 'APPROVED'
                    ? 'positive'
                    : selected.kycStatus === 'REJECTED'
                      ? 'danger'
                      : 'warning'
                }
              >
                {selected.kycStatus}
              </StatusDot>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
                <p className="text-[11px] text-[var(--text-muted)]">GSTIN / Entity Ref</p>
                <p className="mt-1 font-mono text-xs font-medium tabular-nums text-[var(--text-primary)]">
                  {selected.taxOrIdentityRef}
                </p>
              </div>
              <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
                <p className="text-[11px] text-[var(--text-muted)]">Masked PAN</p>
                <p className="mt-1 font-mono text-xs font-medium tabular-nums text-[var(--text-primary)]">
                  {selected.panMasked ?? 'Not provided'}
                </p>
              </div>
            </div>

            <div className="mt-5">
              <h3 className="text-xs font-medium text-[var(--text-primary)]">
                Document verification checklist (inspect & confirm all before approval)
              </h3>
              <div className="mt-2.5 divide-y divide-[var(--border-hairline)] rounded-[8px] border border-[var(--border-hairline)]">
                {selected.documents.length === 0 ? (
                  <p className="px-4 py-4 text-xs text-[var(--text-muted)]">
                    Applicant has not uploaded documents yet.
                  </p>
                ) : (
                  selected.documents.map((doc) => {
                    const key = `${selected.entityId}-${doc.id}`;
                    return (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                      >
                        <div className="flex items-center gap-3">
                          <Checkbox
                            id={key}
                            checked={checks[key] === true}
                            onCheckedChange={(val) =>
                              setChecks((prev) => ({ ...prev, [key]: val === true }))
                            }
                          />
                          <Label htmlFor={key} className="text-xs font-medium">
                            {doc.documentType}
                          </Label>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[var(--text-muted)]">
                            {doc.originalFilename}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`Download ${doc.originalFilename}`}
                            onClick={() =>
                              void downloadProtectedFile(
                                doc.downloadPath,
                                doc.originalFilename,
                              ).catch(() => toast.error('Unable to download document'))
                            }
                          >
                            <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </Button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-[var(--border-hairline)] pt-5">
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => setDecisionOpen('REJECTED')}
              >
                Reject application
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDecisionOpen('RESUBMIT_REQUIRED')}
              >
                Request resubmission
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!allDocsChecked}
                onClick={() => setDecisionOpen('APPROVED')}
              >
                Approve verification
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Reason KYC Decision Modal */}
      <Dialog open={decisionOpen !== null} onOpenChange={(o) => !o && setDecisionOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm KYC decision: {decisionOpen}</DialogTitle>
            <DialogDescription>
              Every KYC status transition requires an audit reason and writes an immutable audit log
              entry.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 space-y-4">
            {decisionOpen !== 'APPROVED' && (
              <div className="space-y-1.5">
                <Label>Structured reason code</Label>
                <Select value={reasonCode} onValueChange={setReasonCode}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TRADE_CERT_UNREADABLE">TRADE_CERT_UNREADABLE</SelectItem>
                    <SelectItem value="GSTIN_MISMATCH">GSTIN_MISMATCH</SelectItem>
                    <SelectItem value="BANK_PROOF_INCOMPLETE">BANK_PROOF_INCOMPLETE</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="kyc-audit-note">Mandatory reviewer note (min 5 chars)</Label>
              <Textarea
                id="kyc-audit-note"
                value={auditNote}
                onChange={(e) => setAuditNote(e.target.value)}
                placeholder="State document checks or corrective instructions for applicant..."
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setDecisionOpen(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant={decisionOpen === 'REJECTED' ? 'danger' : 'primary'}
                disabled={submitting || auditNote.trim().length < 5}
                onClick={() => void submitDecision()}
              >
                {submitting ? 'Writing audit entry...' : 'Confirm decision'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </WorkspaceShell>
  );
}
