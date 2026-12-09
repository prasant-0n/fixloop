'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { BookingDto } from '@fixloop/contracts';
import { CalendarClock } from 'lucide-react';
import {
  Alert,
  Button,
  Calendar,
  EmptyState,
  MoneyDisplay,
  SkeletonTableRow,
  StatusDot,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { TECHNICIAN_NAV_GROUPS } from '@/lib/workspace-data';

function toIstDateString(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export default function TechnicianJobsPage() {
  const [bookings, setBookings] = useState<BookingDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ bookings: BookingDto[] }>('/bookings');
      setBookings(res.bookings);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load assigned jobs');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  const acceptBooking = async (bookingId: string) => {
    setAcceptingId(bookingId);
    try {
      await apiRequest(`/bookings/${bookingId}/accept`, {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({}),
      });
      toast.success('Booking accepted and slot locked');
      await loadJobs();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to accept booking');
    } finally {
      setAcceptingId(null);
    }
  };

  const selectedDateIst = selectedDate ? toIstDateString(selectedDate) : null;
  const visible = selectedDateIst
    ? bookings.filter((b) => b.scheduledDateIst === selectedDateIst)
    : bookings;

  return (
    <WorkspaceShell
      title="Active jobs & daily IST route"
      subtitle="Mobile-first field dispatch queue locked to conflict-free IST slots"
      requiredRoles={['TECHNICIAN']}
      navGroups={TECHNICIAN_NAV_GROUPS}
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Filter route date (IST)
            </p>
            {selectedDate && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSelectedDate(undefined)}
              >
                Show all dates
              </Button>
            )}
          </div>
          <Calendar mode="single" selected={selectedDate} onSelect={setSelectedDate} />
        </div>

        <div className="space-y-3 lg:col-span-8">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-medium text-[var(--text-primary)]">
              Assigned IST visits ({visible.length})
            </h2>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              {selectedDateIst ?? 'All scheduled dates'} · Asia/Kolkata
            </span>
          </div>

          {loading ? (
            <div className="space-y-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <SkeletonTableRow />
              <SkeletonTableRow />
            </div>
          ) : error ? (
            <Alert tone="danger">{error}</Alert>
          ) : visible.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="No bookings match this filter"
              description="Accept matched quotes or direct fixed-price dispatches to lock visits into your route."
            />
          ) : (
            <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
              {visible.map((job) => (
                <div
                  key={job.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                >
                  <Link href={`/technician/jobs/${job.id}`} className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
                      <span className="font-medium text-[var(--text-primary)]">{job.code}</span>
                      <span className="text-[var(--text-secondary)]">
                        {job.scheduledDateIst} {job.scheduledStartLocal}–{job.scheduledEndLocal} IST
                      </span>
                      <span className="text-[var(--text-muted)]">PIN {job.pincodeSnapshot}</span>
                    </div>
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      {job.serviceName}
                    </p>
                  </Link>
                  <div className="flex items-center gap-3">
                    <MoneyDisplay amount={job.finalTotalInr} size="sm" />
                    <StatusDot
                      tone={
                        job.status === 'COMPLETED'
                          ? 'positive'
                          : job.status === 'CONFIRMED' || job.status === 'IN_PROGRESS'
                            ? 'accent'
                            : 'warning'
                      }
                    >
                      {job.status}
                    </StatusDot>
                    {job.status === 'PENDING_ACCEPTANCE' && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={acceptingId === job.id}
                        onClick={() => void acceptBooking(job.id)}
                      >
                        {acceptingId === job.id ? 'Locking...' : 'Accept'}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </WorkspaceShell>
  );
}
