'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { BookingDto, DisputeCategory, DisputeDto, ReviewDto } from '@fixloop/contracts';
import {
  ArrowLeft,
  CalendarClock,
  Download,
  FileImage,
  Shield,
  ShieldAlert,
  Star,
} from 'lucide-react';
import {
  Alert,
  Button,
  Calendar,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  MoneyDisplay,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SkeletonSplitPane,
  StatusDot,
  Stepper,
  Textarea,
  type StepItem,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest, downloadProtectedFile } from '@/lib/api-client';
import { CUSTOMER_NAV_GROUPS } from '@/lib/workspace-data';

function toIstDateString(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

const RESCHEDULE_WINDOWS = [
  { label: '10:00 – 12:00 IST', start: '10:00', end: '12:00' },
  { label: '12:00 – 14:00 IST', start: '12:00', end: '14:00' },
  { label: '14:30 – 16:30 IST', start: '14:30', end: '16:30' },
  { label: '17:00 – 19:00 IST', start: '17:00', end: '19:00' },
] as const;

export default function CustomerBookingDetailPage() {
  const params = useParams<{ id: string }>();
  const bookingId = params.id;

  const [booking, setBooking] = useState<BookingDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mutatingCoId, setMutatingCoId] = useState<string | null>(null);
  const [confirmingCompletion, setConfirmingCompletion] = useState(false);

  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState<Date | undefined>(() => new Date());
  const [windowIdx, setWindowIdx] = useState('0');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [submittingReschedule, setSubmittingReschedule] = useState(false);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelNotes, setCancelNotes] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const [review, setReview] = useState<ReviewDto | null>(null);
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const [bookingDisputes, setBookingDisputes] = useState<DisputeDto[]>([]);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeCategory, setDisputeCategory] = useState<DisputeCategory>('QUALITY');
  const [disputeTitle, setDisputeTitle] = useState('');
  const [disputeDescription, setDisputeDescription] = useState('');
  const [submittingDispute, setSubmittingDispute] = useState(false);

  const loadBooking = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const dto = await apiRequest<BookingDto>(`/bookings/${bookingId}`);
      setBooking(dto);
      const [disputesRes, reviewRes] = await Promise.all([
        apiRequest<{ disputes: DisputeDto[] }>(`/disputes?bookingId=${bookingId}`).catch(() => ({
          disputes: [],
        })),
        dto.status === 'COMPLETED'
          ? apiRequest<ReviewDto>(`/bookings/${bookingId}/review`).catch(() => null)
          : Promise.resolve(null),
      ]);
      setBookingDisputes(disputesRes.disputes);
      setReview(reviewRes);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load booking');
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    void loadBooking();
  }, [loadBooking]);

  const handleRespondCo = async (coId: string, decision: 'APPROVED' | 'REJECTED') => {
    setMutatingCoId(coId);
    try {
      await apiRequest(`/change-orders/${coId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      toast.success(
        decision === 'APPROVED'
          ? 'Change order approved and included in completion total'
          : 'Change order declined — original quote scope preserved',
      );
      await loadBooking();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : 'Unable to respond to change order',
      );
    } finally {
      setMutatingCoId(null);
    }
  };

  const handleConfirmCompletion = async () => {
    if (!booking) return;
    setConfirmingCompletion(true);
    try {
      await apiRequest(`/bookings/${booking.id}/confirm-completion`, {
        method: 'POST',
      });
      toast.success('Job completed and workmanship warranty snapshot issued');
      await loadBooking();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to confirm completion');
    } finally {
      setConfirmingCompletion(false);
    }
  };

  const handleProposeReschedule = async () => {
    if (!booking || !rescheduleDate) return;
    const win = RESCHEDULE_WINDOWS[Number(windowIdx)] ?? RESCHEDULE_WINDOWS[0]!;
    setSubmittingReschedule(true);
    try {
      await apiRequest(`/bookings/${booking.id}/reschedule-requests`, {
        method: 'POST',
        body: JSON.stringify({
          proposedDateIst: toIstDateString(rescheduleDate),
          proposedStartLocal: win.start,
          proposedEndLocal: win.end,
          reason: rescheduleReason.trim(),
        }),
      });
      toast.success('Reschedule proposal sent for counterparty confirmation');
      setRescheduleOpen(false);
      setRescheduleReason('');
      await loadBooking();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to request reschedule');
    } finally {
      setSubmittingReschedule(false);
    }
  };

  const handleCancel = async () => {
    if (!booking) return;
    setCancelling(true);
    try {
      await apiRequest(`/bookings/${booking.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({
          reasonCode: 'CUSTOMER_CANCELLED',
          notes: cancelNotes.trim(),
        }),
      });
      toast.success('Booking cancelled');
      setCancelOpen(false);
      setCancelNotes('');
      await loadBooking();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to cancel booking');
    } finally {
      setCancelling(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking || reviewComment.trim().length < 5) return;
    setSubmittingReview(true);
    try {
      const created = await apiRequest<ReviewDto>(`/bookings/${booking.id}/reviews`, {
        method: 'POST',
        headers: {
          'Idempotency-Key': `review-${booking.id}-${crypto.randomUUID()}`,
        },
        body: JSON.stringify({
          rating,
          title: reviewTitle.trim() || undefined,
          comment: reviewComment.trim(),
        }),
      });
      setReview(created);
      setReviewTitle('');
      setReviewComment('');
      toast.success('Verified booking review published');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to submit review');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleOpenDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking || disputeTitle.trim().length < 5 || disputeDescription.trim().length < 15) {
      return;
    }
    setSubmittingDispute(true);
    try {
      const created = await apiRequest<DisputeDto>(`/bookings/${booking.id}/disputes`, {
        method: 'POST',
        headers: {
          'Idempotency-Key': `dispute-${booking.id}-${crypto.randomUUID()}`,
        },
        body: JSON.stringify({
          category: disputeCategory,
          title: disputeTitle.trim(),
          description: disputeDescription.trim(),
        }),
      });
      setBookingDisputes((prev) => [created, ...prev]);
      setDisputeOpen(false);
      setDisputeTitle('');
      setDisputeDescription('');
      toast.success(`Independent dispute ${created.code} opened`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to open dispute');
    } finally {
      setSubmittingDispute(false);
    }
  };

  const lifecycleSteps: StepItem[] = booking
    ? [
        {
          id: 'created',
          title: 'Booking created',
          detail: booking.quotationCode ?? 'Direct fixed-price',
          status: 'completed',
        },
        {
          id: 'confirmed',
          title: 'Slot locked',
          detail: `${booking.scheduledDateIst} ${booking.scheduledStartLocal}–${booking.scheduledEndLocal}`,
          status: booking.status === 'PENDING_ACCEPTANCE' ? 'current' : 'completed',
        },
        {
          id: 'progress',
          title: 'Check-in & execution',
          detail: booking.checkinOtpLast4 ? `OTP ${booking.checkinOtpLast4}` : 'Pending assignment',
          status: ['IN_PROGRESS', 'COMPLETION_PENDING', 'COMPLETED'].includes(booking.status)
            ? booking.status === 'IN_PROGRESS'
              ? 'current'
              : 'completed'
            : 'upcoming',
        },
        {
          id: 'complete',
          title: 'Completion sign-off',
          detail: booking.status === 'COMPLETED' ? 'Warranty active' : 'After-photo sign-off',
          status:
            booking.status === 'COMPLETED'
              ? 'completed'
              : booking.status === 'COMPLETION_PENDING'
                ? 'current'
                : 'upcoming',
        },
      ]
    : [];

  const canRescheduleOrCancel =
    booking && ['PENDING_ACCEPTANCE', 'CONFIRMED'].includes(booking.status);

  return (
    <WorkspaceShell
      title={booking ? `${booking.code} · Live booking dossier` : 'Booking detail'}
      subtitle={
        booking
          ? `${booking.serviceName} · ${booking.scheduledDateIst} ${booking.scheduledStartLocal}–${booking.scheduledEndLocal} IST`
          : 'Slot lock, check-in OTP, change orders, and warranty certificate'
      }
      requiredRoles={['CUSTOMER']}
      navGroups={CUSTOMER_NAV_GROUPS}
    >
      {loading ? (
        <SkeletonSplitPane />
      ) : error || !booking ? (
        <Alert tone="danger">{error ?? 'Booking could not be found.'}</Alert>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
            <div className="space-y-1">
              <Link
                href="/customer/bookings"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
                Back to bookings
              </Link>
              <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-[var(--text-secondary)]">
                <span>{booking.code}</span>
                <span>·</span>
                <span>
                  {booking.citySnapshot} PIN {booking.pincodeSnapshot}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusDot
                tone={
                  booking.status === 'COMPLETED'
                    ? 'positive'
                    : booking.status === 'CANCELLED' ||
                        booking.status === 'EXPIRED' ||
                        booking.status === 'NO_SHOW'
                      ? 'danger'
                      : 'accent'
                }
              >
                {booking.status}
              </StatusDot>
              {canRescheduleOrCancel && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setRescheduleOpen(true)}
                  >
                    Reschedule slot
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCancelOpen(true)}
                  >
                    Cancel booking
                  </Button>
                </>
              )}
              {booking.status === 'COMPLETION_PENDING' && (
                <Button
                  type="button"
                  size="sm"
                  disabled={confirmingCompletion}
                  onClick={() => void handleConfirmCompletion()}
                >
                  {confirmingCompletion ? 'Confirming completion...' : 'Confirm completion'}
                </Button>
              )}
            </div>
          </div>

          <Stepper steps={lifecycleSteps} />

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              {booking.checkinOtpLast4 && booking.status === 'CONFIRMED' && (
                <Alert tone="neutral">
                  Share arrival check-in OTP{' '}
                  <span className="font-mono font-semibold tabular-nums">
                    {booking.checkinOtpLast4}
                  </span>{' '}
                  with your technician upon doorstep arrival to begin work.
                </Alert>
              )}

              <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
                <h2 className="text-sm font-medium text-[var(--text-primary)]">
                  Evidence gallery ({booking.evidence.length})
                </h2>
                {booking.evidence.length === 0 ? (
                  <p className="mt-2 text-xs text-[var(--text-muted)]">
                    Before and after technician inspection photos will appear here.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-[var(--border-hairline)] rounded-[8px] border border-[var(--border-hairline)]">
                    {booking.evidence.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <FileImage
                            className="h-4 w-4 text-[var(--text-muted)]"
                            strokeWidth={1.5}
                          />
                          <span className="font-mono text-[11px] text-[var(--accent-primary)]">
                            {ev.evidenceStage}
                          </span>
                          <span className="font-mono text-[var(--text-primary)]">
                            {ev.originalFilename}
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            void downloadProtectedFile(ev.downloadPath, ev.originalFilename).catch(
                              () => toast.error('Unable to download evidence photo'),
                            )
                          }
                        >
                          <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {booking.changeOrders.length > 0 && (
                <div className="space-y-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
                  <h2 className="text-sm font-medium text-[var(--text-primary)]">
                    Change orders ({booking.changeOrders.length})
                  </h2>
                  {booking.changeOrders.map((co) => (
                    <div
                      key={co.id}
                      className="space-y-2 rounded-[8px] border border-[var(--border-hairline)] p-4 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-medium text-[var(--text-primary)]">
                          {co.code} · {co.title}
                        </span>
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
                      <div className="flex items-center justify-between pt-2">
                        <MoneyDisplay amount={co.additionalTotalInr} size="sm" />
                        {co.status === 'PROPOSED' && (
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={mutatingCoId === co.id}
                              onClick={() => void handleRespondCo(co.id, 'REJECTED')}
                            >
                              Decline
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={mutatingCoId === co.id}
                              onClick={() => void handleRespondCo(co.id, 'APPROVED')}
                            >
                              Approve extra work
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
                <h2 className="text-sm font-medium text-[var(--text-primary)]">
                  Audit timeline ({booking.events.length})
                </h2>
                <div className="mt-3 space-y-2 text-xs">
                  {booking.events.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2 last:border-none last:pb-0"
                    >
                      <div>
                        <span className="font-mono font-medium text-[var(--text-primary)]">
                          {ev.eventType}
                        </span>
                        {ev.notes && (
                          <span className="ml-2 text-[var(--text-secondary)]">{ev.notes}</span>
                        )}
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                        {new Date(ev.createdAt).toLocaleString('en-IN', {
                          timeZone: 'Asia/Kolkata',
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <aside className="space-y-4 lg:col-span-5">
              <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
                <h3 className="text-sm font-medium text-[var(--text-primary)]">
                  Authorized financial summary
                </h3>
                <dl className="mt-4 space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-[var(--text-muted)]">Quoted base</dt>
                    <dd>
                      <MoneyDisplay amount={booking.quotedTotalInr} size="sm" />
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[var(--text-muted)]">Approved extras</dt>
                    <dd>
                      <MoneyDisplay amount={booking.approvedExtraInr} size="sm" />
                    </dd>
                  </div>
                  <div className="flex justify-between border-t border-[var(--border-hairline)] pt-2.5">
                    <dt className="font-medium text-[var(--text-primary)]">Authorized total</dt>
                    <dd>
                      <MoneyDisplay amount={booking.finalTotalInr} size="md" />
                    </dd>
                  </div>
                </dl>
              </div>

              {booking.warranty && (
                <div className="space-y-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-xs">
                  <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                    <Shield className="h-4 w-4 text-[var(--status-positive)]" strokeWidth={1.5} />
                    <span>{booking.warranty.warrantyDays}-day workmanship warranty</span>
                  </div>
                  <p className="text-[var(--text-secondary)]">{booking.warranty.warrantyTerms}</p>
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">
                    Valid until{' '}
                    {new Date(booking.warranty.expiresAt).toLocaleDateString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                    })}
                  </p>
                </div>
              )}

              {booking.status === 'COMPLETED' && (
                <div className="space-y-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-xs">
                  <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                    <Star className="h-4 w-4 text-[var(--accent-primary)]" strokeWidth={1.5} />
                    <span>Verified booking review</span>
                  </div>
                  {review ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-medium text-[var(--accent-primary)]">
                          {review.rating} / 5 rating
                        </span>
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          {review.moderationStatus}
                        </span>
                      </div>
                      {review.title && (
                        <p className="font-medium text-[var(--text-primary)]">{review.title}</p>
                      )}
                      <p className="text-[var(--text-secondary)]">{review.comment}</p>
                      {review.technicianResponse && (
                        <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-3">
                          <span className="font-medium text-[var(--text-primary)]">
                            Technician response:
                          </span>{' '}
                          <span className="text-[var(--text-secondary)]">
                            {review.technicianResponse}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <form onSubmit={(e) => void handleSubmitReview(e)} className="space-y-3">
                      <div className="space-y-1">
                        <Label>Rating (1–5)</Label>
                        <div className="flex gap-1.5">
                          {[1, 2, 3, 4, 5].map((starVal) => (
                            <Button
                              key={starVal}
                              type="button"
                              size="sm"
                              variant={rating === starVal ? 'primary' : 'outline'}
                              onClick={() => setRating(starVal)}
                            >
                              {starVal}
                            </Button>
                          ))}
                        </div>
                      </div>
                      <Input
                        value={reviewTitle}
                        onChange={(e) => setReviewTitle(e.target.value)}
                        placeholder="Short headline (optional)"
                        className="h-8 text-xs"
                      />
                      <Textarea
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder="Share feedback on punctuality, workmanship, and pricing accuracy..."
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={submittingReview || reviewComment.trim().length < 5}
                      >
                        {submittingReview ? 'Submitting...' : 'Publish review'}
                      </Button>
                    </form>
                  )}
                </div>
              )}

              <div className="space-y-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                    <ShieldAlert
                      className="h-4 w-4 text-[var(--status-warning)]"
                      strokeWidth={1.5}
                    />
                    <span>Independent disputes ({bookingDisputes.length})</span>
                  </div>
                  {booking.status !== 'PENDING_ACCEPTANCE' && booking.status !== 'EXPIRED' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setDisputeOpen(true)}
                    >
                      Open dispute
                    </Button>
                  )}
                </div>

                {bookingDisputes.length === 0 ? (
                  <p className="text-[var(--text-secondary)]">
                    Disputes track independently of booking status so completion records remain
                    unaltered.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {bookingDisputes.map((d) => (
                      <div
                        key={d.id}
                        className="rounded-[8px] border border-[var(--border-hairline)] p-3"
                      >
                        <div className="flex items-center justify-between font-mono text-[11px]">
                          <span className="font-medium text-[var(--text-primary)]">{d.code}</span>
                          <StatusDot tone={d.status === 'RESOLVED' ? 'positive' : 'warning'}>
                            {d.status}
                          </StatusDot>
                        </div>
                        <p className="mt-1 font-medium text-[var(--text-primary)]">{d.title}</p>
                        <Link
                          href="/customer/support"
                          className="mt-1.5 inline-block font-medium text-[var(--accent-primary)] hover:underline"
                        >
                          Manage evidence & timeline
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </aside>
          </div>
        </div>
      )}

      <Dialog open={rescheduleOpen} onOpenChange={setRescheduleOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4" strokeWidth={1.5} />
              Propose mutually confirmed IST reschedule
            </DialogTitle>
            <DialogDescription>
              Slot confirmation is atomically re-verified with PostgreSQL btree_gist locks.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-4">
            <Calendar mode="single" selected={rescheduleDate} onSelect={setRescheduleDate} />
            <div className="space-y-1.5">
              <Label>Preferred IST window</Label>
              <Select value={windowIdx} onValueChange={setWindowIdx}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RESCHEDULE_WINDOWS.map((win, idx) => (
                    <SelectItem key={win.label} value={String(idx)}>
                      {win.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="resched-reason">Reason (min 5 chars)</Label>
              <Textarea
                id="resched-reason"
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={submittingReschedule}
                onClick={() => setRescheduleOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={submittingReschedule || rescheduleReason.trim().length < 5}
                onClick={() => void handleProposeReschedule()}
              >
                {submittingReschedule ? 'Sending...' : 'Send reschedule request'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel booking {booking?.code}</DialogTitle>
            <DialogDescription>
              Bookings within 2 hours of start time are recorded under late cancellation policy.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-4">
            <Textarea
              value={cancelNotes}
              onChange={(e) => setCancelNotes(e.target.value)}
              placeholder="Cancellation reason (min 5 chars)..."
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={cancelling}
                onClick={() => setCancelOpen(false)}
              >
                Keep booking
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={cancelling || cancelNotes.trim().length < 5}
                onClick={() => void handleCancel()}
              >
                {cancelling ? 'Cancelling...' : 'Confirm cancellation'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={disputeOpen} onOpenChange={setDisputeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Open independent dispute for {booking?.code}</DialogTitle>
            <DialogDescription>
              Dispute lifecycle runs separately from booking state so evidence and resolution remain
              fully auditable.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleOpenDispute(e)} className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label>Dispute category</Label>
              <Select
                value={disputeCategory}
                onValueChange={(v) => setDisputeCategory(v as DisputeCategory)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="QUALITY">Workmanship quality</SelectItem>
                  <SelectItem value="INCOMPLETE_WORK">Incomplete job scope</SelectItem>
                  <SelectItem value="OVERCHARGE">Unauthorized extra charges</SelectItem>
                  <SelectItem value="NO_SHOW">Technician no-show</SelectItem>
                  <SelectItem value="WARRANTY">Warranty honor dispute</SelectItem>
                  <SelectItem value="OTHER">Other issue</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dsp-title">Summary (min 5 chars)</Label>
              <Input
                id="dsp-title"
                value={disputeTitle}
                onChange={(e) => setDisputeTitle(e.target.value)}
                placeholder="Brief title of the dispute..."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dsp-desc">Detailed explanation (min 15 chars)</Label>
              <Textarea
                id="dsp-desc"
                value={disputeDescription}
                onChange={(e) => setDisputeDescription(e.target.value)}
                placeholder="Describe what happened vs agreed quotation or warranty terms..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={submittingDispute}
                onClick={() => setDisputeOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  submittingDispute ||
                  disputeTitle.trim().length < 5 ||
                  disputeDescription.trim().length < 15
                }
              >
                {submittingDispute ? 'Opening...' : 'Submit dispute'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </WorkspaceShell>
  );
}
