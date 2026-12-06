'use client';

import Link from 'next/link';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight } from 'lucide-react';
import { Button, StatusDot } from '@fixloop/ui';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ADMIN_NAV_GROUPS } from '@/lib/workspace-data';

const BOOKINGS_VS_CONFLICTS = [
  { day: '01 Dec', bookings: 198, conflicts: 18 },
  { day: '02 Dec', bookings: 224, conflicts: 14 },
  { day: '03 Dec', bookings: 242, conflicts: 29 },
  { day: '04 Dec', bookings: 215, conflicts: 11 },
  { day: '05 Dec', bookings: 268, conflicts: 16 },
];

const CITY_TURNAROUND = [
  { city: 'Bengaluru', medianMins: 14, targetMins: 25 },
  { city: 'Pune', medianMins: 18, targetMins: 25 },
  { city: 'Hyderabad', medianMins: 21, targetMins: 25 },
  { city: 'Chennai', medianMins: 24, targetMins: 25 },
];

const PRIORITY_ITEMS = [
  {
    code: 'APP-902',
    queue: 'KYC review',
    summary: 'Deccan Electricals LLP · Organization + 4 technicians (Bengaluru)',
    sla: '02h 18m left',
    tone: 'warning' as const,
    href: '/admin/verification',
  },
  {
    code: 'EXC-412',
    queue: 'Provider SLA breach risk',
    summary: 'BKG-8821 unassigned for 96m (threshold 120m)',
    sla: '24m left',
    tone: 'danger' as const,
    href: '/admin/exceptions',
  },
  {
    code: 'DLQ-019',
    queue: 'BullMQ dead-letter job',
    summary: 'notification.sms.otp_relay retry exhausted (3 attempts)',
    sla: 'Action needed',
    tone: 'danger' as const,
    href: '/admin/exceptions',
  },
];

export default function AdminDashboardPage() {
  return (
    <WorkspaceShell
      title="Operations control center"
      subtitle="KYC review queues, booking exceptions, disputes, and immutable audit governance"
      requiredRoles={['ADMIN', 'SUPER_ADMIN', 'MODERATOR', 'SUPPORT_AGENT']}
      navGroups={ADMIN_NAV_GROUPS}
      headerMeta={<StatusDot tone="positive">0 active slot deadlocks</StatusDot>}
    >
      {/* Flush Ops KPI Strip */}
      <div className="grid grid-cols-2 divide-x divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] sm:grid-cols-4 sm:divide-y-0">
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-secondary)]">Pending KYC reviews</p>
          <p className="mt-1.5 font-mono text-2xl font-medium leading-none tabular-nums">3</p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">Least-privilege review</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-secondary)]">Booking exceptions</p>
          <p className="mt-1.5 font-mono text-2xl font-medium leading-none tabular-nums text-[var(--status-warning)]">
            3
          </p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">SLA & withdrawal alerts</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-secondary)]">Open disputes & tickets</p>
          <p className="mt-1.5 font-mono text-2xl font-medium leading-none tabular-nums">2</p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">Internal notes isolated</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-secondary)]">Failed BullMQ jobs</p>
          <p className="mt-1.5 font-mono text-2xl font-medium leading-none tabular-nums text-[var(--status-danger)]">
            1
          </p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">Dead-letter queue</p>
        </div>
      </div>

      {/* Restrained Recharts Telemetry Row */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <section className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-[var(--text-primary)]">
                Daily bookings vs. prevented 409 slot conflicts
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                PostgreSQL `btree_gist` exclusion rejections (IST)
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <StatusDot tone="accent">Confirmed bookings</StatusDot>
              <StatusDot tone="neutral">Prevented 409</StatusDot>
            </div>
          </div>

          <div className="mt-4 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={BOOKINGS_VS_CONFLICTS} barGap={4}>
                <CartesianGrid
                  vertical={false}
                  stroke="rgba(24, 24, 27, 0.08)"
                  strokeDasharray="2 2"
                />
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#71717a', fontSize: 11, fontFamily: 'var(--font-mono)' }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#71717a', fontSize: 11, fontFamily: 'var(--font-mono)' }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-hairline)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="bookings" name="Bookings" fill="#0f766e" radius={[4, 4, 0, 0]} />
                <Bar
                  dataKey="conflicts"
                  name="Prevented 409"
                  fill="#a1a1aa"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-medium text-[var(--text-primary)]">
                Median first-quote turnaround (IST)
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">SLA target: under 25 minutes</p>
            </div>
            <span className="font-mono text-xs text-[var(--text-muted)]">Target 25m</span>
          </div>

          <div className="mt-5 space-y-4">
            {CITY_TURNAROUND.map((row) => (
              <div key={row.city} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-primary)]">{row.city}</span>
                  <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                    {row.medianMins}m / {row.targetMins}m
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent-primary)]"
                    style={{ width: `${Math.min(100, (row.medianMins / row.targetMins) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Priority Ops Action Queue */}
      <section className="mt-6 space-y-3">
        <h2 className="text-base font-medium text-[var(--text-primary)]">
          Priority attention queue
        </h2>
        <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          {PRIORITY_ITEMS.map((item) => (
            <div
              key={item.code}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
            >
              <div>
                <div className="flex items-center gap-3 font-mono text-xs">
                  <span className="font-medium text-[var(--text-primary)]">{item.code}</span>
                  <span className="text-[var(--text-muted)]">{item.queue}</span>
                </div>
                <p className="mt-1 text-sm text-[var(--text-primary)]">{item.summary}</p>
              </div>
              <div className="flex items-center gap-4">
                <StatusDot tone={item.tone}>{item.sla}</StatusDot>
                <Button asChild size="sm" variant="outline">
                  <Link href={item.href}>
                    Inspect
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </Link>
                </Button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </WorkspaceShell>
  );
}
