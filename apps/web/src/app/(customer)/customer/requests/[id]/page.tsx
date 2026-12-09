'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { RepairRequestDto } from '@fixloop/contracts';
import { ArrowLeft, Download, FileImage } from 'lucide-react';
import {
  Alert,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Label,
  SkeletonSplitPane,
  StatusDot,
  Textarea,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest, downloadProtectedFile } from '@/lib/api-client';
import { CUSTOMER_NAV_GROUPS } from '@/lib/workspace-data';

export default function CustomerRequestDetailPage() {
  const params = useParams<{ id: string }>();
  const requestId = params.id;

  const [requestDto, setRequestDto] = useState<RepairRequestDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const loadRequest = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<RepairRequestDto>(`/repair-requests/${requestId}`);
      setRequestDto(data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load repair request');
    } finally {
      setLoading(false);
    }
  }, [requestId]);

  useEffect(() => {
    void loadRequest();
  }, [loadRequest]);

  const handleCancel = async () => {
    setCancelling(true);
    try {
      const updated = await apiRequest<RepairRequestDto>(`/repair-requests/${requestId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ cancelReason: cancelReason.trim() }),
      });
      setRequestDto(updated);
      setCancelOpen(false);
      setCancelReason('');
      toast.success('Repair request cancelled');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to cancel request');
    } finally {
      setCancelling(false);
    }
  };

  const canCancel =
    requestDto && ['DRAFT', 'OPEN_FOR_QUOTES', 'QUOTED'].includes(requestDto.status);

  return (
    <WorkspaceShell
      title={requestDto ? `${requestDto.code} · Request dossier` : 'Repair request detail'}
      subtitle={
        requestDto
          ? `${requestDto.serviceName} · ${requestDto.citySnapshot} PIN ${requestDto.pincodeSnapshot}`
          : 'Inspect diagnostic attachments, matching status, and incoming quotations'
      }
      requiredRoles={['CUSTOMER']}
      navGroups={CUSTOMER_NAV_GROUPS}
    >
      {loading ? (
        <SkeletonSplitPane />
      ) : error || !requestDto ? (
        <Alert tone="danger">{error ?? 'Repair request could not be found.'}</Alert>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
            <div className="space-y-1">
              <Link
                href="/customer/requests"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
                Back to requests
              </Link>
              <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-[var(--text-secondary)]">
                <span>{requestDto.code}</span>
                <span>·</span>
                <span>
                  {requestDto.preferredDateIst} {requestDto.preferredStartLocal}–
                  {requestDto.preferredEndLocal} IST
                </span>
                <span>·</span>
                <span>{requestDto.candidatesOfferedCount} matched specialists</span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <StatusDot
                tone={
                  requestDto.status === 'BOOKED'
                    ? 'positive'
                    : requestDto.status === 'CANCELLED' || requestDto.status === 'EXPIRED'
                      ? 'danger'
                      : 'warning'
                }
              >
                {requestDto.status}
              </StatusDot>
              {canCancel && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCancelOpen(true)}
                >
                  Cancel request
                </Button>
              )}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-7">
              <div>
                <h2 className="text-base font-medium text-[var(--text-primary)]">
                  {requestDto.title}
                </h2>
                <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">
                  {requestDto.description}
                </p>
              </div>

              <div className="border-t border-[var(--border-hairline)] pt-4">
                <h3 className="text-xs font-medium text-[var(--text-primary)]">
                  Diagnostic attachments ({requestDto.attachments.length})
                </h3>
                {requestDto.attachments.length === 0 ? (
                  <p className="mt-2 text-xs text-[var(--text-muted)]">
                    No photos attached to this request.
                  </p>
                ) : (
                  <div className="mt-2.5 divide-y divide-[var(--border-hairline)] rounded-[8px] border border-[var(--border-hairline)]">
                    {requestDto.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <FileImage
                            className="h-4 w-4 text-[var(--text-muted)]"
                            strokeWidth={1.5}
                          />
                          <span className="font-mono text-[var(--text-primary)]">
                            {att.originalFilename}
                          </span>
                          <span className="text-[var(--text-muted)]">
                            ({(att.byteSize / 1024).toFixed(1)} KB · EXIF stripped)
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Download ${att.originalFilename}`}
                          onClick={() =>
                            void downloadProtectedFile(
                              att.downloadPath,
                              att.originalFilename,
                            ).catch(() => toast.error('Unable to download attachment'))
                          }
                        >
                          <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <aside className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-5">
              <h3 className="text-sm font-medium text-[var(--text-primary)]">
                Service address & matching summary
              </h3>
              <dl className="mt-4 space-y-3 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--text-muted)]">Address</dt>
                  <dd className="text-right text-[var(--text-primary)]">
                    {requestDto.streetLineSnapshot}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--text-muted)]">PIN cluster</dt>
                  <dd className="font-mono tabular-nums text-[var(--text-primary)]">
                    {requestDto.citySnapshot} · {requestDto.pincodeSnapshot}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--text-muted)]">Quoting privacy</dt>
                  <dd className="text-right text-[var(--text-secondary)]">Masked during bidding</dd>
                </div>
              </dl>

              <Alert tone="neutral" className="mt-5">
                Matched specialists ({requestDto.candidatesOfferedCount}) can now inspect your
                masked fault dossier and prepare itemized INR quotes (Phase 7).
              </Alert>
            </aside>
          </div>
        </div>
      )}

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel repair request</DialogTitle>
            <DialogDescription>
              Pending technician leads will be closed and archived with your reason.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cancel-reason">Cancellation reason (min 5 chars)</Label>
              <Textarea
                id="cancel-reason"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason for closing request..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={cancelling}
                onClick={() => setCancelOpen(false)}
              >
                Keep request
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={cancelling || cancelReason.trim().length < 5}
                onClick={() => void handleCancel()}
              >
                {cancelling ? 'Cancelling...' : 'Confirm cancellation'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </WorkspaceShell>
  );
}
