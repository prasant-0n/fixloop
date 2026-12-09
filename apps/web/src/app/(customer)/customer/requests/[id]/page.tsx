'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { ChangeOrderDto, QuotationDto, RepairRequestDto } from '@fixloop/contracts';
import { ArrowLeft, CheckCircle2, Download, FileImage, Lock, ShieldCheck } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Label,
  MoneyDisplay,
  SkeletonSplitPane,
  StatusDot,
  Textarea,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest, downloadProtectedFile } from '@/lib/api-client';
import { CUSTOMER_NAV_GROUPS } from '@/lib/workspace-data';

function quoteTone(status: QuotationDto['status']): 'positive' | 'warning' | 'danger' | 'accent' {
  if (status === 'ACCEPTED') return 'positive';
  if (status === 'SUBMITTED') return 'accent';
  if (status === 'REJECTED' || status === 'EXPIRED') return 'danger';
  return 'warning';
}

export default function CustomerRequestDetailPage() {
  const params = useParams<{ id: string }>();
  const requestId = params.id;

  const [requestDto, setRequestDto] = useState<RepairRequestDto | null>(null);
  const [quotations, setQuotations] = useState<QuotationDto[]>([]);
  const [changeOrders, setChangeOrders] = useState<ChangeOrderDto[]>([]);
  const [approvedCoTotalInr, setApprovedCoTotalInr] = useState('0.00');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const [acceptTarget, setAcceptTarget] = useState<QuotationDto | null>(null);
  const [acceptIdempotencyKey, setAcceptIdempotencyKey] = useState<string>('');
  const [accepting, setAccepting] = useState(false);
  const [conflictBanner, setConflictBanner] = useState<string | null>(null);

  const [revisionTarget, setRevisionTarget] = useState<QuotationDto | null>(null);
  const [revisionNote, setRevisionNote] = useState('');
  const [requestingRevision, setRequestingRevision] = useState(false);

  const [mutatingQuoteId, setMutatingQuoteId] = useState<string | null>(null);
  const [mutatingCoId, setMutatingCoId] = useState<string | null>(null);

  const loadRequest = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, quotesRes] = await Promise.all([
        apiRequest<RepairRequestDto>(`/repair-requests/${requestId}`),
        apiRequest<{ quotations: QuotationDto[] }>(`/repair-requests/${requestId}/quotations`),
      ]);
      setRequestDto(data);
      setQuotations(quotesRes.quotations);

      const acceptedQuote = quotesRes.quotations.find((q) => q.status === 'ACCEPTED');
      if (acceptedQuote) {
        const coRes = await apiRequest<{
          changeOrders: ChangeOrderDto[];
          approvedAdditionalTotalInr: string;
        }>(`/quotations/${acceptedQuote.id}/change-orders`);
        setChangeOrders(coRes.changeOrders);
        setApprovedCoTotalInr(coRes.approvedAdditionalTotalInr);
      } else {
        setChangeOrders([]);
        setApprovedCoTotalInr('0.00');
      }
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

  const openAcceptModal = (quote: QuotationDto) => {
    setConflictBanner(null);
    setAcceptTarget(quote);
    setAcceptIdempotencyKey(crypto.randomUUID());
  };

  const confirmAcceptQuote = async () => {
    if (!acceptTarget) return;
    setAccepting(true);
    setConflictBanner(null);
    try {
      const accepted = await apiRequest<QuotationDto>(`/quotations/${acceptTarget.id}/accept`, {
        method: 'POST',
        headers: { 'Idempotency-Key': acceptIdempotencyKey },
        body: JSON.stringify({}),
      });
      toast.success(`Quotation ${accepted.code} accepted and snapshot locked`);
      setAcceptTarget(null);
      await loadRequest();
    } catch (err) {
      if (err instanceof ApiClientError && (err.status === 409 || err.status === 422)) {
        setConflictBanner(err.message);
        await loadRequest();
      } else {
        toast.error(err instanceof ApiClientError ? err.message : 'Failed to accept quotation');
      }
    } finally {
      setAccepting(false);
    }
  };

  const handleRejectQuote = async (quote: QuotationDto) => {
    setMutatingQuoteId(quote.id);
    try {
      await apiRequest(`/quotations/${quote.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Declined by customer during comparison' }),
      });
      toast.success(`Quotation ${quote.code} declined`);
      await loadRequest();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to reject quotation');
    } finally {
      setMutatingQuoteId(null);
    }
  };

  const submitRevisionRequest = async () => {
    if (!revisionTarget) return;
    setRequestingRevision(true);
    try {
      await apiRequest(`/quotations/${revisionTarget.id}/request-revision`, {
        method: 'POST',
        body: JSON.stringify({ note: revisionNote.trim() }),
      });
      toast.success(`Revision requested for ${revisionTarget.code}`);
      setRevisionTarget(null);
      setRevisionNote('');
      await loadRequest();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to request revision');
    } finally {
      setRequestingRevision(false);
    }
  };

  const respondChangeOrder = async (coId: string, decision: 'APPROVED' | 'REJECTED') => {
    setMutatingCoId(coId);
    try {
      await apiRequest(`/change-orders/${coId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      toast.success(
        decision === 'APPROVED'
          ? 'Change order approved and added to authorized scope'
          : 'Change order declined — original quote snapshot unchanged',
      );
      await loadRequest();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : 'Unable to respond to change order',
      );
    } finally {
      setMutatingCoId(null);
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
          {conflictBanner && <Alert tone="warning">{conflictBanner}</Alert>}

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
                {quotations.length === 0
                  ? `Matched specialists (${requestDto.candidatesOfferedCount}) can now inspect your masked fault dossier and submit itemized INR quotes.`
                  : `${quotations.length} quotation revision(s) received. Review itemized labour/parts and warranty terms below.`}
              </Alert>
            </aside>
          </div>

          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-medium text-[var(--text-primary)]">
                  Quotations comparison ({quotations.length})
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  All amounts verified server-side in INR decimal arithmetic. Accepting a quote
                  locks terms immutably and declines competing offers.
                </p>
              </div>
            </div>

            {quotations.length === 0 ? (
              <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-xs text-[var(--text-secondary)]">
                No quotations submitted yet for {requestDto.code}.
              </div>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {quotations.map((q) => (
                  <div
                    key={q.id}
                    className="flex flex-col justify-between space-y-4 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
                  >
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-medium text-[var(--text-primary)]">
                              {q.code}
                            </span>
                            <Badge tone="neutral">v{q.version}</Badge>
                            {q.status === 'ACCEPTED' && (
                              <Badge tone="positive">
                                <Lock className="mr-1 h-3 w-3" strokeWidth={1.5} />
                                Immutable snapshot
                              </Badge>
                            )}
                          </div>
                          <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                            {q.technicianName ?? q.organizationName ?? 'Verified Specialist'}{' '}
                            {q.technicianCode && (
                              <span className="font-mono text-xs text-[var(--text-muted)]">
                                ({q.technicianCode})
                              </span>
                            )}
                          </p>
                        </div>
                        <StatusDot tone={quoteTone(q.status)}>{q.status}</StatusDot>
                      </div>

                      <div className="divide-y divide-[var(--border-hairline)] rounded-[8px] border border-[var(--border-hairline)] text-xs">
                        {q.items.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-3 px-3 py-2"
                          >
                            <div>
                              <span className="mr-2 font-mono text-[11px] text-[var(--text-muted)]">
                                {item.itemType}
                              </span>
                              <span className="text-[var(--text-primary)]">{item.description}</span>
                              <span className="ml-2 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                                × {item.quantity}
                              </span>
                            </div>
                            <MoneyDisplay amount={item.lineTotalInr} size="sm" />
                          </div>
                        ))}
                      </div>

                      <dl className="grid grid-cols-2 gap-2 text-xs text-[var(--text-secondary)]">
                        <div>
                          Warranty: <span className="font-mono tabular-nums">{q.warrantyDays}</span>{' '}
                          days
                        </div>
                        <div className="text-right">
                          Discount: <span className="font-mono tabular-nums">₹{q.discountInr}</span>
                        </div>
                        <div className="col-span-2 text-[var(--text-secondary)]">
                          Scope: {q.scopeNotes}
                        </div>
                        {q.revisionNote && (
                          <div className="col-span-2 text-[var(--text-muted)]">
                            Revision note: {q.revisionNote}
                          </div>
                        )}
                      </dl>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-3">
                      <div>
                        <span className="block text-[11px] text-[var(--text-muted)]">
                          Quoted total (tax ₹{q.taxInr})
                        </span>
                        <MoneyDisplay amount={q.totalInr} size="md" />
                      </div>

                      {q.status === 'SUBMITTED' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={mutatingQuoteId === q.id || accepting}
                            onClick={() => void handleRejectQuote(q)}
                          >
                            Decline
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={mutatingQuoteId === q.id || accepting}
                            onClick={() => {
                              setRevisionNote('');
                              setRevisionTarget(q);
                            }}
                          >
                            Request revision
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={mutatingQuoteId === q.id || accepting}
                            onClick={() => openAcceptModal(q)}
                          >
                            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.5} />
                            Accept quote
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {changeOrders.length > 0 && (
            <section className="space-y-4 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
                <div>
                  <h2 className="text-base font-medium text-[var(--text-primary)]">
                    Additional work & change orders ({changeOrders.length})
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Extra chargeable items are excluded from completion totals until explicitly
                    approved.
                  </p>
                </div>
                <div className="text-right">
                  <span className="block text-[11px] text-[var(--text-muted)]">
                    Approved additional total
                  </span>
                  <MoneyDisplay amount={approvedCoTotalInr} size="md" />
                </div>
              </div>

              <div className="space-y-3">
                {changeOrders.map((co) => (
                  <div
                    key={co.id}
                    className="space-y-3 rounded-[8px] border border-[var(--border-hairline)] p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-medium text-[var(--text-primary)]">
                          {co.code}
                        </span>
                        <span className="font-medium text-[var(--text-primary)]">{co.title}</span>
                      </div>
                      <StatusDot
                        tone={
                          co.status === 'APPROVED'
                            ? 'positive'
                            : co.status === 'PROPOSED'
                              ? 'warning'
                              : 'danger'
                        }
                      >
                        {co.status}
                      </StatusDot>
                    </div>
                    <p className="text-[var(--text-secondary)]">{co.justification}</p>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-3">
                      <MoneyDisplay amount={co.additionalTotalInr} size="sm" />
                      {co.status === 'PROPOSED' && (
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={mutatingCoId === co.id}
                            onClick={() => void respondChangeOrder(co.id, 'REJECTED')}
                          >
                            Decline extra work
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={mutatingCoId === co.id}
                            onClick={() => void respondChangeOrder(co.id, 'APPROVED')}
                          >
                            {mutatingCoId === co.id
                              ? 'Recording decision...'
                              : 'Approve change order'}
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      <Dialog open={Boolean(acceptTarget)} onOpenChange={(o) => !o && setAcceptTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm irreversible quotation acceptance</DialogTitle>
            <DialogDescription>
              Accepting {acceptTarget?.code} freezes line-item pricing as an immutable snapshot and
              automatically declines competing quotations.
            </DialogDescription>
          </DialogHeader>
          {acceptTarget && (
            <div className="mt-4 space-y-4 text-xs">
              <div className="flex items-center justify-between rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
                <div>
                  <p className="font-medium text-[var(--text-primary)]">
                    {acceptTarget.technicianName ?? 'Verified Specialist'}
                  </p>
                  <p className="text-[var(--text-muted)]">
                    {acceptTarget.warrantyDays}-day workmanship warranty
                  </p>
                </div>
                <MoneyDisplay amount={acceptTarget.totalInr} size="lg" />
              </div>
              <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                <ShieldCheck
                  className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
                  strokeWidth={1.5}
                />
                <span>Protected by idempotent transaction key and PostgreSQL snapshot lock.</span>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={accepting}
                  onClick={() => setAcceptTarget(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={accepting}
                  onClick={() => void confirmAcceptQuote()}
                >
                  {accepting ? 'Locking quotation...' : 'Confirm & accept quote'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(revisionTarget)} onOpenChange={(o) => !o && setRevisionTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request revision on {revisionTarget?.code}</DialogTitle>
            <DialogDescription>
              Marks the current version superseded and notifies the specialist with your revision
              note.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rev-note">Revision note (min 5 chars)</Label>
              <Textarea
                id="rev-note"
                value={revisionNote}
                onChange={(e) => setRevisionNote(e.target.value)}
                placeholder="Specify itemized parts, warranty duration, or discount clarification..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={requestingRevision}
                onClick={() => setRevisionTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={requestingRevision || revisionNote.trim().length < 5}
                onClick={() => void submitRevisionRequest()}
              >
                {requestingRevision ? 'Sending request...' : 'Request revision'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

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
