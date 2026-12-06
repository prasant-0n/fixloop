'use client';

import Link from 'next/link';
import { ArrowRight, CalendarCheck, ShieldCheck } from 'lucide-react';
import { Button, MoneyDisplay, StatusDot } from '@fixloop/ui';
import { WorkspaceShell } from '@/components/workspace-shell';
import { TECHNICIAN_NAV_GROUPS } from '@/lib/workspace-data';

const TODAY_SHIFTS = [
  {
    id: 'bkg-8809',
    code: 'BKG-8809',
    windowIst: '09:30 – 11:00 IST',
    title: 'MCB tripping under geyser load',
    pinCode: '560038',
    amountInr: '1450.00',
    status: 'COMPLETED' as const,
  },
  {
    id: 'bkg-8814',
    code: 'BKG-8814',
    windowIst: '14:30 – 16:00 IST',
    title: 'Split AC cooling loss & coil drain fault',
    pinCode: '560034',
    amountInr: '2200.00',
    status: 'IN_PROGRESS' as const,
  },
  {
    id: 'bkg-8819',
    code: 'BKG-8819',
    windowIst: '17:00 – 18:30 IST',
    title: 'Washing machine inlet solenoid fault',
    pinCode: '560102',
    amountInr: '1180.00',
    status: 'CONFIRMED' as const,
  },
];

export default function TechnicianDashboardPage() {
  return (
    <WorkspaceShell
      title="Technician workbench"
      subtitle="Today's IST route, masked PIN leads, schedule blocks, and KYC status"
      requiredRoles={['TECHNICIAN']}
      navGroups={TECHNICIAN_NAV_GROUPS}
      headerMeta={<StatusDot tone="positive">On duty · IST</StatusDot>}
    >
      <div className="grid grid-cols-2 divide-x divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] sm:grid-cols-4 sm:divide-y-0">
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-secondary)]">Matched PIN leads</p>
          <p className="mt-1.5 font-mono text-2xl font-medium leading-none tabular-nums">3</p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">PINs 560034 · 560038 · 560102</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-secondary)]">Active submitted quotes</p>
          <p className="mt-1.5 font-mono text-2xl font-medium leading-none tabular-nums">2 / 10</p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">Max 10 concurrent quota</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-secondary)]">Today’s IST shifts</p>
          <p className="mt-1.5 font-mono text-2xl font-medium leading-none tabular-nums">3</p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">Zero overlapping slots</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-secondary)]">Completed today</p>
          <div className="mt-1.5">
            <MoneyDisplay amount="1450.00" size="lg" />
          </div>
          <p className="mt-1.5 text-xs text-[var(--text-muted)]">1 of 3 completed</p>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-12">
        <section className="space-y-3 lg:col-span-8">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-medium text-[var(--text-primary)]">
              Today’s IST shift queue
            </h2>
            <Link
              href="/technician/jobs"
              className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
            >
              Open calendar & jobs
            </Link>
          </div>

          <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {TODAY_SHIFTS.map((shift) => (
              <div
                key={shift.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
                    <span className="font-medium text-[var(--text-primary)]">{shift.code}</span>
                    <span className="text-[var(--text-secondary)]">{shift.windowIst}</span>
                    <span className="text-[var(--text-muted)]">PIN {shift.pinCode}</span>
                  </div>
                  <p className="text-sm font-medium text-[var(--text-primary)]">{shift.title}</p>
                </div>

                <div className="flex items-center gap-4">
                  <MoneyDisplay amount={shift.amountInr} size="sm" />
                  <StatusDot
                    tone={
                      shift.status === 'COMPLETED'
                        ? 'positive'
                        : shift.status === 'IN_PROGRESS'
                          ? 'warning'
                          : 'accent'
                    }
                  >
                    {shift.status === 'COMPLETED'
                      ? 'Completed'
                      : shift.status === 'IN_PROGRESS'
                        ? 'Active job'
                        : 'Upcoming'}
                  </StatusDot>
                  <Button
                    asChild
                    size="sm"
                    variant={shift.status === 'IN_PROGRESS' ? 'primary' : 'outline'}
                  >
                    <Link href={`/technician/jobs/${shift.id}`}>
                      Open
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </Link>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
                <ShieldCheck className="h-4 w-4 text-[var(--accent-primary)]" strokeWidth={1.5} />
                <span>Compliance & KYC</span>
              </div>
              <StatusDot tone="positive">Verified</StatusDot>
            </div>
            <p className="mt-2 text-xs leading-5 text-[var(--text-secondary)]">
              Identity and trade certificate verified (`TECH-318`). Keep schedule blocks current to
              avoid slot-acceptance SLA penalties.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline">
                <Link href="/technician/verification">Inspect KYC docs</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/technician/schedule">
                  <CalendarCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Weekly schedule
                </Link>
              </Button>
            </div>
          </div>
        </aside>
      </div>
    </WorkspaceShell>
  );
}
