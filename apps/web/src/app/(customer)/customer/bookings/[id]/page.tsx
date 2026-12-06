'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CalendarClock, Shield, Wrench } from 'lucide-react';
import {
  Alert,
  Button,
  Calendar,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Label,
  MoneyDisplay,
  StatusDot,
  Stepper,
  Textarea,
  type StepItem,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { CUSTOMER_NAV_GROUPS } from '@/lib/workspace-data';

export default function CustomerBookingDetailPage() {
  const [changeOrderState, setChangeOrderState] = useState<'pending' | 'approved' | 'declined'>(
    'pending',
  );
  const [mutatingCo, setMutatingCo] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState<Date | undefined>(() => new Date());
  const [rescheduleWindow, setRescheduleWindow] = useState('Tomorrow, 10:00 – 12:00 IST');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [completionConfirmed, setCompletionConfirmed] = useState(false);

  const handleChangeOrder = async (decision: 'approved' | 'declined') => {
    setMutatingCo(true);
    await new Promise((resolve) => setTimeout(resolve, 550));
    setMutatingCo(false);
    setChangeOrderState(decision);
    toast.success(
      decision === 'approved'
        ? 'Change order CO-104 approved (+INR 450.00)'
        : 'Change order CO-104 declined — scope remains INR 2,200.00',
    );
  };

  const lifecycleSteps: StepItem[] = [
    { id: 'quoted', title: 'Quote QUO-918 accepted', detail: '11:48 IST', status: 'completed' },
    { id: 'locked', title: 'IST slot locked', detail: '14:30 – 16:00 IST', status: 'completed' },
    {
      id: 'otp',
      title: 'Check-in OTP verified',
      detail: 'OTP 4829 · 14:34 IST',
      status: 'completed',
    },
    {
      id: 'work',
      title: 'Work & change order',
      detail:
        changeOrderState === 'pending'
          ? 'CO-104 awaiting sign-off'
          : changeOrderState === 'approved'
            ? 'CO-104 approved'
            : 'Original scope only',
      status: completionConfirmed ? 'completed' : 'current',
    },
    {
      id: 'complete',
      title: 'Completion sign-off',
      detail: completionConfirmed ? 'Verified & closed' : 'Awaiting after-photos',
      status: completionConfirmed ? 'completed' : 'upcoming',
    },
  ];

  const finalTotal = changeOrderState === 'approved' ? '2650.00' : '2200.00';

  return (
    <WorkspaceShell
      title="BKG-8814 · Live booking ledger"
      subtitle="Split AC cooling loss and indoor drain leak · Koramangala 560034"
      requiredRoles={['CUSTOMER']}
      navGroups={CUSTOMER_NAV_GROUPS}
    >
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
              <span>BKG-8814</span>
              <span>·</span>
              <span>Today, 14:30 – 16:00 IST</span>
              <span>·</span>
              <span>Address unlocked for assigned technician</span>
            </div>
          </div>
          <StatusDot tone={completionConfirmed ? 'positive' : 'warning'}>
            {completionConfirmed ? 'Completed & signed off' : 'Work in progress'}
          </StatusDot>
        </div>

        <Stepper steps={lifecycleSteps} />

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left 8-col Execution & Revision Ledger */}
          <div className="space-y-6 lg:col-span-8">
            <section className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
                <div>
                  <h2 className="text-base font-medium text-[var(--text-primary)]">
                    Field change-order revision (CO-104)
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    Accepted quotes are immutable snapshots. Extra parts require your explicit
                    approval before billing.
                  </p>
                </div>
                <StatusDot
                  tone={
                    changeOrderState === 'approved'
                      ? 'positive'
                      : changeOrderState === 'declined'
                        ? 'neutral'
                        : 'warning'
                  }
                >
                  {changeOrderState === 'approved'
                    ? 'Revision approved'
                    : changeOrderState === 'declined'
                      ? 'Revision declined'
                      : 'Approval required'}
                </StatusDot>
              </div>

              <div className="mt-4 divide-y divide-[var(--border-hairline)] text-[13px]">
                <div className="flex items-center justify-between py-3">
                  <div>
                    <div className="font-medium text-[var(--text-primary)]">Base Quote QUO-918</div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      Inspection, coil service labour & condensate clamp allowance
                    </div>
                  </div>
                  <MoneyDisplay amount="2200.00" size="md" />
                </div>

                <div className="flex items-center justify-between py-3">
                  <div>
                    <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                      <span className="font-mono text-xs text-[var(--text-muted)]">CO-104</span>
                      <span>35 MFD outdoor condenser capacitor replacement</span>
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      Parts INR 450.00 · Additional labour INR 0.00 · Diagnostic meter photo
                      attached
                    </div>
                  </div>
                  <MoneyDisplay amount="450.00" size="md" delta />
                </div>

                <div className="flex items-center justify-between bg-[var(--bg-subtle)]/40 px-3 py-3">
                  <span className="font-medium text-[var(--text-primary)]">
                    Effective booking cap
                  </span>
                  <MoneyDisplay amount={finalTotal} size="lg" />
                </div>
              </div>

              {changeOrderState === 'pending' && (
                <div className="mt-5 flex flex-wrap justify-end gap-3 border-t border-[var(--border-hairline)] pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={mutatingCo}
                    onClick={() => void handleChangeOrder('declined')}
                  >
                    Decline CO-104
                  </Button>
                  <Button
                    type="button"
                    disabled={mutatingCo}
                    onClick={() => void handleChangeOrder('approved')}
                  >
                    {mutatingCo ? 'Recording approval...' : 'Approve CO-104 (+INR 450.00)'}
                  </Button>
                </div>
              )}
            </section>

            {/* Evidence & Completion Confirmation */}
            <section className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
              <h2 className="text-base font-medium text-[var(--text-primary)]">
                Before & after evidence ledger
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Uploaded directly to private storage (`var/uploads`) and stamped with IST capture
                time.
              </p>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-[var(--text-primary)]">
                      BEFORE_CAP_TEST.jpg
                    </span>
                    <span className="font-mono text-[var(--text-muted)]">14:41 IST</span>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-[var(--text-secondary)]">
                    Clamp meter reading 2.4 uF on outdoor condenser terminal (rated 35 uF ±5%).
                  </p>
                </div>

                <div className="rounded-[8px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)]/40 p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-[var(--text-primary)]">
                      AFTER_COMPLETION_LOG
                    </span>
                    <span className="font-mono text-[var(--text-muted)]">
                      {completionConfirmed ? '15:25 IST' : 'Pending'}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-[var(--text-secondary)]">
                    {completionConfirmed
                      ? 'Vent delta temperature 11.4°C verified and signed off.'
                      : 'Awaiting technician after-work test photo before final confirmation.'}
                  </p>
                </div>
              </div>

              {!completionConfirmed && (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
                  <span className="text-xs text-[var(--text-secondary)]">
                    Confirm once cooling restore and clean-up match the quote scope.
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    disabled={changeOrderState === 'pending'}
                    onClick={() => {
                      setCompletionConfirmed(true);
                      toast.success('Completion confirmed — 30-day warranty activated');
                    }}
                  >
                    Confirm job completion
                  </Button>
                </div>
              )}
            </section>
          </div>

          {/* Right 4-col Technician, OTP & Controls */}
          <aside className="space-y-4 lg:col-span-4">
            <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] font-mono text-xs font-medium">
                    KR
                  </div>
                  <div>
                    <Link
                      href="/technicians/tech-318"
                      className="text-sm font-medium text-[var(--text-primary)] hover:text-[var(--accent-primary)] hover:underline"
                    >
                      Karthik R.
                    </Link>
                    <p className="font-mono text-xs text-[var(--text-muted)]">
                      TECH-318 · CoolCare Workshop
                    </p>
                  </div>
                </div>
                <StatusDot tone="positive">Verified</StatusDot>
              </div>

              <div className="mt-4 flex items-center justify-between rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3">
                <div>
                  <p className="text-xs text-[var(--text-secondary)]">Arrival check-in OTP</p>
                  <p className="text-[11px] text-[var(--text-muted)]">Verified 14:34 IST</p>
                </div>
                <span className="font-mono text-xl font-medium tracking-widest tabular-nums text-[var(--text-primary)]">
                  4829
                </span>
              </div>

              <div className="mt-4 space-y-2 border-t border-[var(--border-hairline)] pt-4 text-xs text-[var(--text-secondary)]">
                <div className="flex items-center gap-2">
                  <Shield className="h-3.5 w-3.5 text-[var(--accent-primary)]" strokeWidth={1.5} />
                  <span>30-day workmanship warranty snapshot</span>
                </div>
                <div className="flex items-center gap-2">
                  <Wrench className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                  <span>Unlocked address: Flat 402, 4th Block Koramangala</span>
                </div>
              </div>
            </div>

            <div className="space-y-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <p className="text-xs font-medium text-[var(--text-primary)]">Booking controls</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={() => setRescheduleOpen(true)}
              >
                <CalendarClock className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                Propose mutual reschedule
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={() => setDisputeOpen(true)}
              >
                Report issue or open dispute
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                className="w-full justify-start"
                onClick={() => setCancelOpen(true)}
              >
                Cancel booking
              </Button>
            </div>
          </aside>
        </div>
      </div>

      {/* Mutual Reschedule Modal */}
      <Dialog open={rescheduleOpen} onOpenChange={setRescheduleOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Propose mutual reschedule (IST)</DialogTitle>
            <DialogDescription>
              Proposing a new IST window sends a confirmation prompt to CoolCare Workshop without
              dropping your locked quote rate.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Calendar
              mode="single"
              selected={rescheduleDate}
              onSelect={setRescheduleDate}
              disabled={{ before: new Date(new Date().setHours(0, 0, 0, 0)) }}
            />
            <div className="space-y-2">
              <Label>Preferred IST band</Label>
              {[
                'Tomorrow, 10:00 – 12:00 IST',
                'Tomorrow, 14:30 – 16:30 IST',
                'Tomorrow, 17:00 – 19:00 IST',
              ].map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setRescheduleWindow(slot)}
                  className={`w-full rounded-[8px] border px-3 py-2 text-left font-mono text-xs tabular-nums ${
                    rescheduleWindow === slot
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-subtle)]'
                      : 'border-[var(--border-hairline)]'
                  }`}
                >
                  {slot}
                </button>
              ))}
              <Button
                type="button"
                className="mt-3 w-full"
                onClick={() => {
                  setRescheduleOpen(false);
                  toast.success(`Reschedule proposal sent for ${rescheduleWindow}`);
                }}
              >
                Send reschedule proposal
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Cancel Booking Modal */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel booking BKG-8814</DialogTitle>
            <DialogDescription>
              Technician already verified arrival OTP 4829. An inspection visit fee up to INR 350.00
              may apply per policy.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-3">
            <Label htmlFor="cancel-reason">Cancellation reason</Label>
            <Textarea
              id="cancel-reason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="State reason for audit trail (min 10 characters)"
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setCancelOpen(false)}>
                Keep booking
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={cancelReason.trim().length < 10}
                onClick={() => {
                  setCancelOpen(false);
                  toast.message('Cancellation submitted');
                }}
              >
                Confirm cancellation
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dispute Modal */}
      <Dialog open={disputeOpen} onOpenChange={setDisputeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Open booking dispute</DialogTitle>
            <DialogDescription>
              Support specialists review quote snapshots, check-in timestamps, and photo evidence.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-3">
            <Alert tone="warning">
              Internal ops notes remain confidential; all resolution updates appear in Disputes &
              Support.
            </Alert>
            <Label htmlFor="dispute-reason">Issue details</Label>
            <Textarea
              id="dispute-reason"
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              placeholder="Describe workmanship or billing discrepancy..."
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setDisputeOpen(false)}>
                Close
              </Button>
              <Button
                type="button"
                disabled={disputeReason.trim().length < 10}
                onClick={() => {
                  setDisputeOpen(false);
                  toast.success('Dispute DSP-408 logged with support team');
                }}
              >
                Submit dispute
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </WorkspaceShell>
  );
}
