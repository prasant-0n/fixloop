'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { BookingDto, BookingEvidenceStage, DisputeDto, ReviewDto } from '@fixloop/contracts';
import { ArrowLeft, Camera, Download, MapPin, ShieldAlert, Star } from 'lucide-react';
import {
  Alert,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  MoneyDisplay,
  OtpInput,
  SkeletonSplitPane,
  StatusDot,
  Stepper,
  Textarea,
  type StepItem,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest, downloadProtectedFile } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';
import { TECHNICIAN_NAV_GROUPS } from '@/lib/workspace-data';

export default function TechnicianJobExecutionPage() {
  const params = useParams<{ id: string }>();
  const bookingId = params.id;
  const token = useAuthStore((s) => s.accessToken);

  const [booking, setBooking] = useState<BookingDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [otp, setOtp] = useState('');
  const [starting, setStarting] = useState(false);

  const [uploadingStage, setUploadingStage] = useState<BookingEvidenceStage | null>(null);
  const [completionSummary, setCompletionSummary] = useState('');
  const [submittingCompletion, setSubmittingCompletion] = useState(false);

  const [failOpen, setFailOpen] = useState(false);
  const [failNotes, setFailNotes] = useState('');
  const [failing, setFailing] = useState(false);

  const [respondingReschedId, setRespondingReschedId] = useState<string | null>(null);
  const [review, setReview] = useState<ReviewDto | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [replyingReview, setReplyingReview] = useState(false);
  const [bookingDisputes, setBookingDisputes] = useState<DisputeDto[]>([]);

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

  const handleStartJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking || otp.length !== 4) return;
    setStarting(true);
    try {
      await apiRequest(`/bookings/${booking.id}/start`, {
        method: 'POST',
        body: JSON.stringify({ otp }),
      });
      toast.success('Arrival check-in OTP verified — job execution started');
      await loadBooking();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Invalid check-in OTP');
    } finally {
      setStarting(false);
    }
  };

  const handleUploadEvidence = async (stage: BookingEvidenceStage, file: File | undefined) => {
    if (!booking || !file) return;
    setUploadingStage(stage);
    try {
      const formData = new FormData();
      formData.append('stage', stage);
      formData.append('file', file);

      const res = await fetch(`/api/v1/bookings/${booking.id}/evidence`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'FixLoopWeb',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: formData,
      });
      const json = (await res.json()) as { success?: boolean; error?: { message?: string } };
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? 'Upload failed');
      }
      toast.success(`${stage} evidence uploaded (EXIF scrubbed)`);
      await loadBooking();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to upload evidence');
    } finally {
      setUploadingStage(null);
    }
  };

  const handleSubmitCompletion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    setSubmittingCompletion(true);
    try {
      await apiRequest(`/bookings/${booking.id}/submit-completion`, {
        method: 'POST',
        body: JSON.stringify({ summary: completionSummary.trim() }),
      });
      toast.success('Completion submitted — waiting for customer sign-off');
      await loadBooking();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to submit completion');
    } finally {
      setSubmittingCompletion(false);
    }
  };

  const handleFailService = async () => {
    if (!booking) return;
    setFailing(true);
    try {
      await apiRequest(`/bookings/${booking.id}/fail-service`, {
        method: 'POST',
        body: JSON.stringify({
          reasonCode: 'FAILED_UNDIAGNOSABLE',
          notes: failNotes.trim(),
        }),
      });
      toast.success('Job marked as FAILED_SERVICE');
      setFailOpen(false);
      await loadBooking();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to update job state');
    } finally {
      setFailing(false);
    }
  };

  const handleRescheduleDecision = async (reschedId: string, decision: 'APPROVED' | 'REJECTED') => {
    setRespondingReschedId(reschedId);
    try {
      await apiRequest(`/reschedule-requests/${reschedId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      toast.success(`Reschedule request ${decision}`);
      await loadBooking();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to respond to reschedule');
    } finally {
      setRespondingReschedId(null);
    }
  };

  const afterPhotos = booking?.evidence.filter((e) => e.evidenceStage === 'AFTER') ?? [];
  const pendingReschedule = booking?.rescheduleRequests.find((r) => r.status === 'PENDING') ?? null;

  const steps: StepItem[] = booking
    ? [
        {
          id: 'otp',
          title: 'Check-in OTP',
          detail: booking.status === 'CONFIRMED' ? 'Enter 4-digit OTP' : 'Verified',
          status: booking.status === 'CONFIRMED' ? 'current' : 'completed',
        },
        {
          id: 'evidence',
          title: 'Service evidence',
          detail: `${booking.evidence.length} uploaded (${afterPhotos.length} AFTER)`,
          status:
            booking.status === 'IN_PROGRESS'
              ? 'current'
              : afterPhotos.length > 0
                ? 'completed'
                : 'upcoming',
        },
        {
          id: 'complete',
          title: 'Completion & warranty',
          detail: booking.status,
          status:
            booking.status === 'COMPLETED'
              ? 'completed'
              : booking.status === 'COMPLETION_PENDING'
                ? 'current'
                : 'upcoming',
        },
      ]
    : [];

  return (
    <WorkspaceShell
      title={booking ? `${booking.code} · Field execution` : 'Job execution'}
      subtitle={
        booking
          ? `${booking.serviceName} · ${booking.scheduledDateIst} ${booking.scheduledStartLocal}–${booking.scheduledEndLocal} IST`
          : 'Check-in OTP, photo evidence, and job completion'
      }
      requiredRoles={['TECHNICIAN']}
      navGroups={TECHNICIAN_NAV_GROUPS}
    >
      {loading ? (
        <SkeletonSplitPane />
      ) : error || !booking ? (
        <Alert tone="danger">{error ?? 'Job could not be loaded.'}</Alert>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
            <div className="space-y-1">
              <Link
                href="/technician/jobs"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
                Back to active jobs
              </Link>
              <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <MapPin className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                <span>{booking.streetLineSnapshot}</span>
              </div>
            </div>
            <StatusDot
              tone={
                booking.status === 'COMPLETED'
                  ? 'positive'
                  : booking.status === 'IN_PROGRESS' || booking.status === 'CONFIRMED'
                    ? 'accent'
                    : 'warning'
              }
            >
              {booking.status}
            </StatusDot>
          </div>

          {pendingReschedule && (
            <Alert tone="warning">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <span>
                  Customer proposed reschedule to{' '}
                  <strong className="font-mono">
                    {pendingReschedule.proposedDateIst} {pendingReschedule.proposedStartLocal}–
                    {pendingReschedule.proposedEndLocal} IST
                  </strong>
                  : {pendingReschedule.reason}
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={respondingReschedId === pendingReschedule.id}
                    onClick={() => void handleRescheduleDecision(pendingReschedule.id, 'REJECTED')}
                  >
                    Decline
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={respondingReschedId === pendingReschedule.id}
                    onClick={() => void handleRescheduleDecision(pendingReschedule.id, 'APPROVED')}
                  >
                    Approve slot change
                  </Button>
                </div>
              </div>
            </Alert>
          )}

          <Stepper steps={steps} />

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              {booking.status === 'CONFIRMED' && (
                <form
                  onSubmit={(e) => void handleStartJob(e)}
                  className="space-y-4 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
                >
                  <div>
                    <h2 className="text-sm font-medium text-[var(--text-primary)]">
                      Doorstep check-in verification
                    </h2>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      Enter the 4-digit OTP displayed in the customer&apos;s booking screen.
                    </p>
                  </div>
                  <OtpInput value={otp} onChange={setOtp} length={4} />
                  <Button type="submit" size="sm" disabled={starting || otp.length !== 4}>
                    {starting ? 'Verifying OTP...' : 'Start job execution'}
                  </Button>
                </form>
              )}

              {['CONFIRMED', 'IN_PROGRESS', 'COMPLETION_PENDING'].includes(booking.status) && (
                <div className="space-y-4 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
                  <h2 className="text-sm font-medium text-[var(--text-primary)]">
                    Photo evidence (PNG/JPEG/WebP · EXIF stripped)
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="ev-before" className="text-xs">
                        Upload BEFORE photo
                      </Label>
                      <Input
                        id="ev-before"
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={Boolean(uploadingStage)}
                        onChange={(e) => void handleUploadEvidence('BEFORE', e.target.files?.[0])}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="ev-after" className="text-xs">
                        Upload AFTER photo (required)
                      </Label>
                      <Input
                        id="ev-after"
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={Boolean(uploadingStage)}
                        onChange={(e) => void handleUploadEvidence('AFTER', e.target.files?.[0])}
                      />
                    </div>
                  </div>
                  {booking.evidence.length > 0 && (
                    <div className="divide-y divide-[var(--border-hairline)] rounded-[8px] border border-[var(--border-hairline)] text-xs">
                      {booking.evidence.map((ev) => (
                        <div key={ev.id} className="flex items-center justify-between px-3 py-2">
                          <span>
                            <span className="mr-2 font-mono text-[11px] text-[var(--accent-primary)]">
                              {ev.evidenceStage}
                            </span>
                            {ev.originalFilename}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              void downloadProtectedFile(
                                ev.downloadPath,
                                ev.originalFilename,
                              ).catch(() => toast.error('Unable to download file'))
                            }
                          >
                            <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {booking.status === 'IN_PROGRESS' && (
                <form
                  onSubmit={(e) => void handleSubmitCompletion(e)}
                  className="space-y-4 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-medium text-[var(--text-primary)]">
                      Submit completion summary
                    </h2>
                    <Camera className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                  </div>
                  <Textarea
                    value={completionSummary}
                    onChange={(e) => setCompletionSummary(e.target.value)}
                    placeholder="Document parts installed, readings verified, and post-repair checks (min 10 chars)..."
                    required
                  />
                  <div className="flex flex-wrap justify-between gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setFailOpen(true)}
                    >
                      Report exception / fail job
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={
                        submittingCompletion ||
                        completionSummary.trim().length < 10 ||
                        afterPhotos.length === 0
                      }
                    >
                      {submittingCompletion ? 'Submitting...' : 'Submit for customer sign-off'}
                    </Button>
                  </div>
                </form>
              )}
            </div>

            <aside className="space-y-4 lg:col-span-5">
              <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
                <h3 className="text-sm font-medium text-[var(--text-primary)]">Job totals</h3>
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

              {review && (
                <div className="space-y-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                      <Star className="h-4 w-4 text-[var(--accent-primary)]" strokeWidth={1.5} />
                      <span>Customer review ({review.rating} / 5)</span>
                    </div>
                  </div>
                  <p className="text-[var(--text-secondary)]">{review.comment}</p>
                  {review.technicianResponse ? (
                    <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-3">
                      <span className="font-medium text-[var(--text-primary)]">Your reply:</span>{' '}
                      <span className="text-[var(--text-secondary)]">
                        {review.technicianResponse}
                      </span>
                    </div>
                  ) : (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (replyDraft.trim().length < 5) return;
                        setReplyingReview(true);
                        try {
                          const updated = await apiRequest<ReviewDto>(
                            `/reviews/${review.id}/response`,
                            {
                              method: 'POST',
                              body: JSON.stringify({ response: replyDraft.trim() }),
                            },
                          );
                          setReview(updated);
                          setReplyDraft('');
                          toast.success('Review response posted');
                        } catch (err) {
                          toast.error(
                            err instanceof ApiClientError ? err.message : 'Unable to post reply',
                          );
                        } finally {
                          setReplyingReview(false);
                        }
                      }}
                      className="space-y-2"
                    >
                      <Textarea
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        placeholder="Write a professional public reply..."
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={replyingReview || replyDraft.trim().length < 5}
                      >
                        {replyingReview ? 'Posting...' : 'Post reply'}
                      </Button>
                    </form>
                  )}
                </div>
              )}

              {bookingDisputes.length > 0 && (
                <div className="space-y-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-xs">
                  <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                    <ShieldAlert
                      className="h-4 w-4 text-[var(--status-warning)]"
                      strokeWidth={1.5}
                    />
                    <span>Active disputes ({bookingDisputes.length})</span>
                  </div>
                  {bookingDisputes.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-[8px] border border-[var(--border-hairline)] p-3"
                    >
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <span>{d.code}</span>
                        <StatusDot tone="warning">{d.status}</StatusDot>
                      </div>
                      <p className="mt-1 font-medium text-[var(--text-primary)]">{d.title}</p>
                      <Link
                        href="/technician/support"
                        className="mt-1 inline-block font-medium text-[var(--accent-primary)] hover:underline"
                      >
                        Submit counter-evidence
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </aside>
          </div>
        </div>
      )}

      <Dialog open={failOpen} onOpenChange={setFailOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record service exception</DialogTitle>
            <DialogDescription>
              Closes job as FAILED_SERVICE with an audited operational reason.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-4">
            <Textarea
              value={failNotes}
              onChange={(e) => setFailNotes(e.target.value)}
              placeholder="Diagnostic reason why job cannot be completed..."
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={failing}
                onClick={() => setFailOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={failing || failNotes.trim().length < 5}
                onClick={() => void handleFailService()}
              >
                {failing ? 'Recording...' : 'Confirm FAILED_SERVICE'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </WorkspaceShell>
  );
}
