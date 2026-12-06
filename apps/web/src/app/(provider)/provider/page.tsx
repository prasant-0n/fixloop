'use client';

import Link from 'next/link';
import { ArrowRight, Users } from 'lucide-react';
import { Button, MoneyDisplay, StatusDot } from '@fixloop/ui';
import { WorkspaceShell } from '@/components/workspace-shell';
import { PROVIDER_NAV_GROUPS } from '@/lib/workspace-data';

const URGENT_QUEUE = [
  {
    code: 'BKG-8821',
    title: 'Washing machine drain pump stall',
    pinCode: '560038',
    slotIst: 'Today, 16:30 – 18:00 IST',
    slaRemainingMins: 24,
    totalInr: '2100.00',
  },
  {
    code: 'BKG-8824',
    title: 'Split AC pressure & cooling check',
    pinCode: '560034',
    slotIst: 'Tomorrow, 10:00 – 11:30 IST',
    slaRemainingMins: 78,
    totalInr: '1850.00',
  },
];

export default function ProviderDashboardPage() {
  return (
    <WorkspaceShell
      title="Provider dispatch console"
      subtitle="CoolCare Workshop (ORG-104) · Tenant-isolated staff, offerings, and 120m SLA dispatch"
      requiredRoles={['PROVIDER_MANAGER']}
      navGroups={PROVIDER_NAV_GROUPS}
      headerMeta={<StatusDot tone="positive">PINs 560034 · 560038 · 560095</StatusDot>}
    >
      <div className="grid grid-cols-2 divide-x divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] sm:grid-cols-4 sm:divide-y-0">
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-secondary)]">Active org technicians</p>
          <p className="mt-1.5 font-mono text-2xl font-medium leading-none tabular-nums">4</p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">3 KYC verified · 1 invite open</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-secondary)]">Awaiting assignment</p>
          <p className="mt-1.5 font-mono text-2xl font-medium leading-none tabular-nums text-[var(--status-warning)]">
            2
          </p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">120m acceptance SLA</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-secondary)]">Confirmed org bookings</p>
          <p className="mt-1.5 font-mono text-2xl font-medium leading-none tabular-nums">4</p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">Controlled Hybrid A+C</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-secondary)]">On-time IST arrival</p>
          <p className="mt-1.5 font-mono text-2xl font-medium leading-none tabular-nums">96.4%</p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">30-day rolling average</p>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-12">
        <section className="space-y-3 lg:col-span-8">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-medium text-[var(--text-primary)]">
              Bookings requiring technician assignment
            </h2>
            <Link
              href="/provider/dispatch"
              className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
            >
              Open dispatch board
            </Link>
          </div>

          <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {URGENT_QUEUE.map((item) => (
              <div
                key={item.code}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
              >
                <div>
                  <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                    <span className="font-medium text-[var(--text-primary)]">{item.code}</span>
                    <span className="text-[var(--text-secondary)]">{item.slotIst}</span>
                    <span className="text-[var(--text-muted)]">PIN {item.pinCode}</span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                    {item.title}
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <MoneyDisplay amount={item.totalInr} size="sm" />
                  <StatusDot tone={item.slaRemainingMins <= 30 ? 'danger' : 'warning'}>
                    {item.slaRemainingMins}m SLA left
                  </StatusDot>
                  <Button asChild size="sm">
                    <Link href="/provider/dispatch">
                      Assign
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
            <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
              <Users className="h-4 w-4 text-[var(--accent-primary)]" strokeWidth={1.5} />
              <span>Team invitations & coverage</span>
            </div>
            <p className="mt-2 text-xs leading-5 text-[var(--text-secondary)]">
              Invite technicians using single-use tokens scoped strictly to CoolCare Workshop
              (`ORG-104`).
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline">
                <Link href="/provider/staff">Manage staff directory</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/provider/services">PIN & service matrix</Link>
              </Button>
            </div>
          </div>
        </aside>
      </div>
    </WorkspaceShell>
  );
}
