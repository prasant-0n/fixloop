'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Shield, Star } from 'lucide-react';
import {
  Alert,
  Button,
  Calendar,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  MoneyDisplay,
  StatusDot,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import {
  CUSTOMER_NAV_GROUPS,
  SAMPLE_QUOTES_FOR_REQ_2041,
  type SampleQuote,
} from '@/lib/workspace-data';

const ALTERNATE_IST_SLOTS = ['Tomorrow, 10:00 – 11:30 IST', 'Tomorrow, 14:30 – 16:00 IST'] as const;

export default function CustomerRequestDetailPage() {
  const router = useRouter();
  const [selectedQuoteId, setSelectedQuoteId] = useState<string>(SAMPLE_QUOTES_FOR_REQ_2041[0]!.id);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [conflictOpen, setConflictOpen] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [altDate, setAltDate] = useState<Date | undefined>(() => new Date());
  const [altSlot, setAltSlot] = useState<string>(ALTERNATE_IST_SLOTS[0]);

  const selectedQuote: SampleQuote =
    SAMPLE_QUOTES_FOR_REQ_2041.find((q) => q.id === selectedQuoteId) ??
    SAMPLE_QUOTES_FOR_REQ_2041[0]!;

  const commitAcceptance = async (overrideSlot?: string) => {
    setCommitting(true);
    await new Promise((resolve) => setTimeout(resolve, 650));
    setCommitting(false);

    if (!overrideSlot && selectedQuote.conflictsOnAccept) {
      setConfirmOpen(false);
      setConflictOpen(true);
      return;
    }

    setConfirmOpen(false);
    setConflictOpen(false);
    toast.success('Booking confirmed and IST slot locked');
    router.push('/customer/bookings/bkg-8814');
  };

  return (
    <WorkspaceShell
      title="REQ-2041 · Quotation comparison"
      subtitle="Split AC cooling loss and indoor drain leak · Koramangala 560034"
      requiredRoles={['CUSTOMER']}
      navGroups={CUSTOMER_NAV_GROUPS}
    >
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
              <span>REQ-2041</span>
              <span>·</span>
              <span>PIN 560034 (address masked until lock)</span>
              <span>·</span>
              <span>Submitted 11:20 IST</span>
            </div>
          </div>
          <StatusDot tone="warning">3 verified quotes received</StatusDot>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Side-by-Side Comparison Matrix */}
          <div className="overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] lg:col-span-8">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
              <div>
                <h2 className="text-sm font-medium text-[var(--text-primary)]">
                  Side-by-side itemized quote matrix
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Select a column to inspect confirmation terms. Metro Engineers demonstrates 409
                  slot-conflict recovery.
                </p>
              </div>
              <span className="font-mono text-xs text-[var(--text-muted)]">INR · Tax incl.</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50">
                    <th className="w-40 px-4 py-3 text-xs font-medium text-[var(--text-secondary)]">
                      Criteria
                    </th>
                    {SAMPLE_QUOTES_FOR_REQ_2041.map((quote) => {
                      const active = quote.id === selectedQuoteId;
                      return (
                        <th
                          key={quote.id}
                          className={`min-w-[180px] px-4 py-3 align-top ${
                            active ? 'bg-[var(--accent-subtle)]/70' : ''
                          }`}
                        >
                          <div className="text-sm font-medium text-[var(--text-primary)]">
                            {quote.providerName}
                          </div>
                          <div className="mt-0.5 text-[11px] font-normal text-[var(--text-muted)]">
                            {quote.providerKind} · {quote.verifiedCode}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  <tr>
                    <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">Track record</td>
                    {SAMPLE_QUOTES_FOR_REQ_2041.map((q) => (
                      <td
                        key={q.id}
                        className={`px-4 py-3 ${
                          q.id === selectedQuoteId ? 'bg-[var(--accent-subtle)]/35' : ''
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums">
                          <Star
                            className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                            strokeWidth={1.5}
                          />
                          {q.rating} · {q.completedJobs} jobs
                        </span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">
                      Visit & inspection
                    </td>
                    {SAMPLE_QUOTES_FOR_REQ_2041.map((q) => (
                      <td
                        key={q.id}
                        className={`px-4 py-3 ${
                          q.id === selectedQuoteId ? 'bg-[var(--accent-subtle)]/35' : ''
                        }`}
                      >
                        <MoneyDisplay amount={q.visitFee} size="sm" />
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">
                      Service labour
                    </td>
                    {SAMPLE_QUOTES_FOR_REQ_2041.map((q) => (
                      <td
                        key={q.id}
                        className={`px-4 py-3 ${
                          q.id === selectedQuoteId ? 'bg-[var(--accent-subtle)]/35' : ''
                        }`}
                      >
                        <MoneyDisplay amount={q.labourCharge} size="sm" />
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">
                      Parts allowance cap
                    </td>
                    {SAMPLE_QUOTES_FOR_REQ_2041.map((q) => (
                      <td
                        key={q.id}
                        className={`px-4 py-3 ${
                          q.id === selectedQuoteId ? 'bg-[var(--accent-subtle)]/35' : ''
                        }`}
                      >
                        <MoneyDisplay amount={q.partsAllowance} size="sm" />
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-[var(--bg-subtle)]/35">
                    <td className="px-4 py-3 text-xs font-medium text-[var(--text-primary)]">
                      Snapshot total
                    </td>
                    {SAMPLE_QUOTES_FOR_REQ_2041.map((q) => (
                      <td
                        key={q.id}
                        className={`px-4 py-3 ${
                          q.id === selectedQuoteId ? 'bg-[var(--accent-subtle)]/60' : ''
                        }`}
                      >
                        <MoneyDisplay amount={q.totalInr} size="md" />
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">
                      Earliest IST slot
                    </td>
                    {SAMPLE_QUOTES_FOR_REQ_2041.map((q) => (
                      <td
                        key={q.id}
                        className={`px-4 py-3 font-mono text-xs tabular-nums ${
                          q.id === selectedQuoteId ? 'bg-[var(--accent-subtle)]/35' : ''
                        }`}
                      >
                        {q.slotWindowIst}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">Warranty</td>
                    {SAMPLE_QUOTES_FOR_REQ_2041.map((q) => (
                      <td
                        key={q.id}
                        className={`px-4 py-3 text-xs ${
                          q.id === selectedQuoteId ? 'bg-[var(--accent-subtle)]/35' : ''
                        }`}
                      >
                        {q.warrantyDays}-day workmanship
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">Valid until</td>
                    {SAMPLE_QUOTES_FOR_REQ_2041.map((q) => (
                      <td
                        key={q.id}
                        className={`px-4 py-3 font-mono text-xs tabular-nums text-[var(--text-muted)] ${
                          q.id === selectedQuoteId ? 'bg-[var(--accent-subtle)]/35' : ''
                        }`}
                      >
                        {q.validUntilIst}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">Select</td>
                    {SAMPLE_QUOTES_FOR_REQ_2041.map((q) => {
                      const active = q.id === selectedQuoteId;
                      return (
                        <td
                          key={q.id}
                          className={`px-4 py-3 ${active ? 'bg-[var(--accent-subtle)]/35' : ''}`}
                        >
                          <Button
                            type="button"
                            size="sm"
                            variant={active ? 'primary' : 'outline'}
                            className="w-full"
                            onClick={() => setSelectedQuoteId(q.id)}
                          >
                            {active ? 'Selected' : 'Inspect quote'}
                          </Button>
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Sticky Acceptance Rail */}
          <aside className="lg:col-span-4">
            <div className="sticky top-20 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
                <div>
                  <h2 className="text-base font-medium text-[var(--text-primary)]">
                    Review & lock slot
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {selectedQuote.providerName} ·{' '}
                    <span className="font-mono">{selectedQuote.verifiedCode}</span>
                  </p>
                </div>
                <StatusDot tone="accent">Slot lock on confirm</StatusDot>
              </div>

              <div className="mt-4 divide-y divide-[var(--border-hairline)] text-xs">
                <div className="flex justify-between py-2">
                  <span className="text-[var(--text-secondary)]">Inspection & diagnosis</span>
                  <MoneyDisplay amount={selectedQuote.visitFee} size="sm" />
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[var(--text-secondary)]">Service labour</span>
                  <MoneyDisplay amount={selectedQuote.labourCharge} size="sm" />
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[var(--text-secondary)]">Parts allowance cap</span>
                  <MoneyDisplay amount={selectedQuote.partsAllowance} size="sm" />
                </div>
                <div className="flex justify-between py-3">
                  <span className="text-sm font-medium text-[var(--text-primary)]">
                    Total payable cap
                  </span>
                  <MoneyDisplay amount={selectedQuote.totalInr} size="lg" />
                </div>
              </div>

              <div className="mt-3 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 p-3.5 text-xs">
                <p className="text-[var(--text-muted)]">IST slot reservation window</p>
                <p className="mt-1 font-mono font-medium tabular-nums text-[var(--text-primary)]">
                  {selectedQuote.slotWindowIst}
                </p>
              </div>

              {selectedQuote.conflictsOnAccept && (
                <Alert tone="warning" className="mt-3 text-xs">
                  This slot simulates a concurrent booking race (`409 BOOKING_SLOT_CONFLICT`) when
                  accepted so you can test recovery UX.
                </Alert>
              )}

              <div className="mt-5 space-y-2.5">
                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  onClick={() => setConfirmOpen(true)}
                >
                  Review & accept quote
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  className="w-full"
                  onClick={() => toast.message('Quote marked as declined')}
                >
                  Decline quote
                </Button>
              </div>

              <p className="mt-4 flex items-start gap-2 text-[11px] leading-4 text-[var(--text-muted)]">
                <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                <span>
                  Accepting locks this quote snapshot, declines competing quotes on REQ-2041, and
                  unmasks your street address for {selectedQuote.providerName}.
                </span>
              </p>
            </div>
          </aside>
        </div>
      </div>

      {/* Irreversible Quote Acceptance Confirmation Modal */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm booking & lock IST slot</DialogTitle>
            <DialogDescription>
              Accepting creates an immutable booking record and unmasks your PIN 560034 street
              address to {selectedQuote.providerName}.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 divide-y divide-[var(--border-hairline)] rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 px-4 text-xs">
            <div className="flex justify-between py-2.5">
              <span className="text-[var(--text-secondary)]">Provider</span>
              <span className="font-medium text-[var(--text-primary)]">
                {selectedQuote.providerName}
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-[var(--text-secondary)]">Locked slot</span>
              <span className="font-mono tabular-nums text-[var(--text-primary)]">
                {selectedQuote.slotWindowIst}
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-[var(--text-secondary)]">Warranty snapshot</span>
              <span className="font-mono tabular-nums text-[var(--text-primary)]">
                {selectedQuote.warrantyDays} days workmanship
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="font-medium text-[var(--text-primary)]">Authorized cap</span>
              <MoneyDisplay amount={selectedQuote.totalInr} size="md" />
            </div>
          </div>

          <div className="mt-6 flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={committing}
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button type="button" disabled={committing} onClick={() => void commitAcceptance()}>
              {committing ? 'Locking slot in PostgreSQL...' : 'Confirm & lock slot'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* 409 BOOKING_SLOT_CONFLICT Deterministic Recovery Modal */}
      <Dialog open={conflictOpen} onOpenChange={setConflictOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <div className="flex items-center gap-2 text-[var(--status-danger)]">
              <AlertTriangle className="h-4 w-4" strokeWidth={1.5} />
              <span className="font-mono text-xs font-medium">409 BOOKING_SLOT_CONFLICT</span>
            </div>
            <DialogTitle>That IST window was just claimed by another booking</DialogTitle>
            <DialogDescription>
              FixLoop enforces database exclusion constraints (`btree_gist`) so technicians are
              never double-booked. Pick the technician’s next open IST slot or return to compare
              other quotes.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
                Next open dates (IST)
              </p>
              <Calendar
                mode="single"
                selected={altDate}
                onSelect={setAltDate}
                disabled={{ before: new Date(new Date().setHours(0, 0, 0, 0)) }}
              />
            </div>
            <div className="space-y-3">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Available IST windows for {selectedQuote.providerName}
              </p>
              <div className="space-y-2">
                {ALTERNATE_IST_SLOTS.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setAltSlot(slot)}
                    className={`w-full rounded-[8px] border px-3 py-2.5 text-left font-mono text-xs tabular-nums transition-colors ${
                      altSlot === slot
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-subtle)] text-[var(--text-primary)]'
                        : 'border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]/50'
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>
              <Button
                type="button"
                className="w-full"
                disabled={committing}
                onClick={() => void commitAcceptance(altSlot)}
              >
                {committing ? 'Re-locking new slot...' : 'Confirm alternate IST slot'}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => {
                  setConflictOpen(false);
                  setSelectedQuoteId(SAMPLE_QUOTES_FOR_REQ_2041[0]!.id);
                }}
              >
                Switch to CoolCare Workshop (Today 14:30 IST)
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </WorkspaceShell>
  );
}
