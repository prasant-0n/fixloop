'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Calendar, MoneyDisplay, StatusDot } from '@fixloop/ui';
import { WorkspaceShell } from '@/components/workspace-shell';
import { TECHNICIAN_NAV_GROUPS } from '@/lib/workspace-data';

const ASSIGNED_JOBS = [
  {
    id: 'bkg-8809',
    code: 'BKG-8809',
    slotIst: '09:30 – 11:00 IST',
    title: 'MCB tripping under geyser load',
    pinCode: '560038',
    totalInr: '1450.00',
    state: 'COMPLETED' as const,
  },
  {
    id: 'bkg-8814',
    code: 'BKG-8814',
    slotIst: '14:30 – 16:00 IST',
    title: 'Split AC cooling loss and indoor drain leak',
    pinCode: '560034',
    totalInr: '2200.00',
    state: 'IN_PROGRESS' as const,
  },
  {
    id: 'bkg-8819',
    code: 'BKG-8819',
    slotIst: '17:00 – 18:30 IST',
    title: 'Washing machine inlet solenoid fault',
    pinCode: '560102',
    totalInr: '1180.00',
    state: 'CONFIRMED' as const,
  },
];

export default function TechnicianJobsPage() {
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(() => new Date());

  return (
    <WorkspaceShell
      title="Active jobs & daily IST route"
      subtitle="Mobile-first field dispatch queue locked to conflict-free IST slots"
      requiredRoles={['TECHNICIAN']}
      navGroups={TECHNICIAN_NAV_GROUPS}
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
            Filter route date (IST)
          </p>
          <Calendar mode="single" selected={selectedDate} onSelect={setSelectedDate} />
        </div>

        <div className="space-y-3 lg:col-span-8">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-medium text-[var(--text-primary)]">
              Assigned IST visits ({ASSIGNED_JOBS.length})
            </h2>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              05 Dec 2026 · Asia/Kolkata
            </span>
          </div>

          <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {ASSIGNED_JOBS.map((job) => (
              <Link
                key={job.id}
                href={`/technician/jobs/${job.id}`}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-[var(--bg-subtle)]/40"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
                    <span className="font-medium text-[var(--text-primary)]">{job.code}</span>
                    <span className="text-[var(--text-secondary)]">{job.slotIst}</span>
                    <span className="text-[var(--text-muted)]">PIN {job.pinCode}</span>
                  </div>
                  <p className="text-sm font-medium text-[var(--text-primary)]">{job.title}</p>
                </div>

                <div className="flex items-center gap-4">
                  <MoneyDisplay amount={job.totalInr} size="sm" />
                  <StatusDot
                    tone={
                      job.state === 'COMPLETED'
                        ? 'positive'
                        : job.state === 'IN_PROGRESS'
                          ? 'warning'
                          : 'accent'
                    }
                  >
                    {job.state === 'COMPLETED'
                      ? 'Completed'
                      : job.state === 'IN_PROGRESS'
                        ? 'In progress'
                        : 'Confirmed'}
                  </StatusDot>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </WorkspaceShell>
  );
}
