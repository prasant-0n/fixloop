'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Camera, MapPin, Phone } from 'lucide-react';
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
  StatusDot,
  Stepper,
  Textarea,
  type StepItem,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { TECHNICIAN_NAV_GROUPS } from '@/lib/workspace-data';

export default function TechnicianJobExecutionPage() {
  const [otp, setOtp] = useState('4829');
  const [checkedIn, setCheckedIn] = useState(true);
  const [beforePhotos, setBeforePhotos] = useState(['BEFORE_CAP_TEST.jpg']);
  const [afterPhotos, setAfterPhotos] = useState<string[]>([]);
  const [changeOrderOpen, setChangeOrderOpen] = useState(false);
  const [coDesc, setCoDesc] = useState('35 MFD outdoor condenser capacitor replacement');
  const [coAmount, setCoAmount] = useState('450.00');
  const [coSent, setCoSent] = useState(true);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [completed, setCompleted] = useState(false);

  const steps: StepItem[] = [
    {
      id: 'otp',
      title: 'Check-in OTP',
      detail: checkedIn ? 'Verified 14:34 IST' : 'Enter 4-digit OTP',
      status: checkedIn ? 'completed' : 'current',
    },
    {
      id: 'before',
      title: 'Before evidence',
      detail: `${beforePhotos.length} uploaded`,
      status: beforePhotos.length > 0 ? 'completed' : 'current',
    },
    {
      id: 'co',
      title: 'Change order',
      detail: coSent ? 'CO-104 (+INR 450.00)' : 'Optional',
      status: completed ? 'completed' : 'current',
    },
    {
      id: 'after',
      title: 'Completion proof',
      detail: completed ? 'Closed' : 'After-photo required',
      status: completed ? 'completed' : 'upcoming',
    },
  ];

  const primaryActionLabel = !checkedIn
    ? 'Verify check-in OTP'
    : afterPhotos.length === 0
      ? 'Upload after-work photo'
      : completed
        ? 'Job completed'
        : 'Mark job complete';

  const handlePrimaryMobileAction = () => {
    if (!checkedIn) {
      if (otp.length === 4) {
        setCheckedIn(true);
        toast.success('Arrival check-in OTP verified');
      }
      return;
    }
    if (afterPhotos.length === 0) {
      setAfterPhotos(['AFTER_COOLING_TEMP_11C.jpg']);
      toast.success('After-work evidence photo uploaded');
      return;
    }
    if (!completed) {
      setCompleted(true);
      toast.success('Booking BKG-8814 marked complete');
    }
  };

  return (
    <WorkspaceShell
      title="BKG-8814 · Field execution"
      subtitle="Split AC cooling loss · Koramangala 4th Block 560034"
      requiredRoles={['TECHNICIAN']}
      navGroups={TECHNICIAN_NAV_GROUPS}
      mobileStickyFooter={
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[11px] text-[var(--text-muted)]">BKG-8814</p>
            <MoneyDisplay amount="2200.00" size="sm" />
          </div>
          <Button
            type="button"
            size="lg"
            className="min-w-[200px]"
            disabled={completed}
            onClick={handlePrimaryMobileAction}
          >
            {primaryActionLabel}
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
          <Link
            href="/technician/jobs"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
            Back to shift queue
          </Link>
          <StatusDot tone={completed ? 'positive' : 'warning'}>
            {completed ? 'Completed & logged' : 'In progress · 14:30 – 16:00 IST'}
          </StatusDot>
        </div>

        <Stepper steps={steps} />

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Unlocked Customer Visit Details */}
          <aside className="space-y-4 lg:col-span-4">
            <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <p className="text-xs text-[var(--text-muted)]">Unlocked customer details</p>
              <h2 className="mt-1 text-base font-medium text-[var(--text-primary)]">Ananya Nair</h2>
              <div className="mt-3 space-y-2 text-xs text-[var(--text-secondary)]">
                <p className="flex items-start gap-2">
                  <MapPin
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
                    strokeWidth={1.5}
                  />
                  <span>Flat 402, 4th Block, Koramangala, Bengaluru 560034</span>
                </p>
                <a
                  href="tel:+919800004312"
                  className="inline-flex items-center gap-2 font-mono tabular-nums text-[var(--accent-primary)] hover:underline"
                >
                  <Phone className="h-3.5 w-3.5" strokeWidth={1.5} />
                  +91 98••••4312 (relay)
                </a>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[var(--border-hairline)] pt-3 text-xs">
                <span className="text-[var(--text-muted)]">Approved base quote</span>
                <MoneyDisplay amount="2200.00" size="md" />
              </div>
            </div>

            <div className="space-y-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <p className="text-xs font-medium text-[var(--text-primary)]">Exception actions</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={() => setChangeOrderOpen(true)}
              >
                Propose spare change order
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                className="w-full justify-start"
                onClick={() => setWithdrawOpen(true)}
              >
                Withdraw from booking
              </Button>
            </div>
          </aside>

          {/* 4-Step Field Execution Controls */}
          <div className="space-y-4 lg:col-span-8">
            <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-medium text-[var(--text-primary)]">
                    1 · Arrival check-in OTP
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Obtain 4-digit start OTP from customer before commencing work.
                  </p>
                </div>
                <StatusDot tone={checkedIn ? 'positive' : 'warning'}>
                  {checkedIn ? 'Verified 14:34 IST' : 'Pending'}
                </StatusDot>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-4">
                <OtpInput length={4} value={otp} onChange={setOtp} disabled={checkedIn} />
                {!checkedIn && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={otp.length !== 4}
                    onClick={() => {
                      setCheckedIn(true);
                      toast.success('Arrival OTP verified');
                    }}
                  >
                    Verify OTP
                  </Button>
                )}
              </div>
            </div>

            <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-medium text-[var(--text-primary)]">
                    2 · Before & after diagnostic photos
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Completion requires at least one after-work photo evidence entry.
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setBeforePhotos((prev) => [...prev, `BEFORE_LOG_${prev.length + 1}.jpg`])
                    }
                  >
                    <Camera className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Add before photo
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setAfterPhotos((prev) => [...prev, `AFTER_LOG_${prev.length + 1}.jpg`])
                    }
                  >
                    <Camera className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Add after photo
                  </Button>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs">
                  <p className="font-medium text-[var(--text-primary)]">Before photos</p>
                  <ul className="mt-1.5 space-y-1 font-mono text-[var(--text-secondary)]">
                    {beforePhotos.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs">
                  <p className="font-medium text-[var(--text-primary)]">After photos</p>
                  {afterPhotos.length === 0 ? (
                    <p className="mt-1.5 text-[var(--text-muted)]">No after-work photos yet</p>
                  ) : (
                    <ul className="mt-1.5 space-y-1 font-mono text-[var(--text-secondary)]">
                      {afterPhotos.map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>

            {coSent && (
              <Alert tone="warning">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span>
                    Change order <strong>CO-104</strong> ({coDesc}) awaiting customer approval for{' '}
                    <MoneyDisplay amount={coAmount} size="sm" delta />.
                  </span>
                </div>
              </Alert>
            )}

            <div className="hidden justify-end lg:flex">
              <Button
                type="button"
                size="lg"
                disabled={completed || afterPhotos.length === 0}
                onClick={() => {
                  setCompleted(true);
                  toast.success('Booking BKG-8814 marked complete');
                }}
              >
                {completed ? 'Job completed' : 'Mark job complete'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Change-Order Modal */}
      <Dialog open={changeOrderOpen} onOpenChange={setChangeOrderOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Propose field change order</DialogTitle>
            <DialogDescription>
              Extra parts or scope cannot be billed without explicit customer approval.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="co-desc">Additional part / scope description</Label>
              <Input id="co-desc" value={coDesc} onChange={(e) => setCoDesc(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="co-amt">Additional INR amount</Label>
              <Input
                id="co-amt"
                type="number"
                step="0.01"
                value={coAmount}
                onChange={(e) => setCoAmount(e.target.value)}
                className="font-mono tabular-nums"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setChangeOrderOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setCoSent(true);
                  setChangeOrderOpen(false);
                  toast.success('Change order sent for customer sign-off');
                }}
              >
                Send change order
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Withdraw Modal */}
      <Dialog open={withdrawOpen} onOpenChange={setWithdrawOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Withdraw from BKG-8814</DialogTitle>
            <DialogDescription>
              Withdrawing from a confirmed booking triggers an immediate Ops exception alert for
              reassignment.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-3">
            <Label htmlFor="withdraw-reason">Mandatory withdrawal reason</Label>
            <Textarea
              id="withdraw-reason"
              value={withdrawReason}
              onChange={(e) => setWithdrawReason(e.target.value)}
              placeholder="Explain safety or emergency constraint..."
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setWithdrawOpen(false)}>
                Keep assignment
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={withdrawReason.trim().length < 10}
                onClick={() => {
                  setWithdrawOpen(false);
                  toast.warning('Withdrawal escalated to Ops exception queue');
                }}
              >
                Confirm withdrawal
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </WorkspaceShell>
  );
}
