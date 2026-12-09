'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { AdminDashboardSummaryDto } from '@fixloop/contracts';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { Alert, Button, SkeletonSplitPane, StatusDot } from '@fixloop/ui';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { ADMIN_NAV_GROUPS } from '@/lib/workspace-data';

export default function AdminDashboardPage() {
  const [summary, setSummary] = useState<AdminDashboardSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const dto = await apiRequest<AdminDashboardSummaryDto>('/admin/dashboard');
      setSummary(dto);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load ops telemetry');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const counts = summary?.counts;

  return (
    <WorkspaceShell
      title="Operations control center"
      subtitle="KYC review queues, booking exceptions, disputes, fraud signals, and immutable audit governance"
      requiredRoles={['ADMIN', 'SUPER_ADMIN', 'MODERATOR', 'SUPPORT_AGENT']}
      navGroups={ADMIN_NAV_GROUPS}
      headerMeta={
        <div className="flex items-center gap-3">
          <StatusDot tone={(counts?.failedJobsCount ?? 0) > 0 ? 'warning' : 'positive'}>
            {counts ? `${counts.failedJobsCount} failed queue items` : 'Checking queues'}
          </StatusDot>
          <Button type="button" size="sm" variant="outline" onClick={() => void loadDashboard()}>
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
            Refresh
          </Button>
        </div>
      }
    >
      {error && <Alert tone="danger">{error}</Alert>}

      {loading || !summary ? (
        <SkeletonSplitPane />
      ) : (
        <>
          <div className="grid grid-cols-2 divide-x divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] sm:grid-cols-4 sm:divide-y-0">
            <div className="px-5 py-4">
              <p className="text-xs text-[var(--text-secondary)]">Pending KYC reviews</p>
              <p className="mt-1.5 font-mono text-2xl font-medium leading-none tabular-nums">
                {summary.counts.pendingKycCount}
              </p>
              <p className="mt-2 text-xs text-[var(--text-muted)]">Least-privilege review</p>
            </div>
            <div className="px-5 py-4">
              <p className="text-xs text-[var(--text-secondary)]">Booking exceptions</p>
              <p className="mt-1.5 font-mono text-2xl font-medium leading-none tabular-nums text-[var(--status-warning)]">
                {summary.counts.unassignedExceptionsCount +
                  summary.counts.overdueJobsCount +
                  summary.counts.noShowExceptionsCount}
              </p>
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                {summary.counts.unassignedExceptionsCount} unassigned ·{' '}
                {summary.counts.overdueJobsCount} overdue
              </p>
            </div>
            <div className="px-5 py-4">
              <p className="text-xs text-[var(--text-secondary)]">Open disputes & tickets</p>
              <p className="mt-1.5 font-mono text-2xl font-medium leading-none tabular-nums">
                {summary.counts.openDisputesCount + summary.counts.openSupportTicketsCount}
              </p>
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                {summary.counts.openDisputesCount} disputes ·{' '}
                {summary.counts.openSupportTicketsCount} tickets
              </p>
            </div>
            <div className="px-5 py-4">
              <p className="text-xs text-[var(--text-secondary)]">Open fraud flags & DLQ</p>
              <p className="mt-1.5 font-mono text-2xl font-medium leading-none tabular-nums text-[var(--status-danger)]">
                {summary.counts.openFraudFlagsCount + summary.counts.failedJobsCount}
              </p>
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                {summary.counts.openFraudFlagsCount} fraud flags · {summary.counts.failedJobsCount}{' '}
                failed jobs
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            <section className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-medium text-[var(--text-primary)]">
                    5-day bookings vs. dispute volume (IST)
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Live PostgreSQL operational ledger aggregate
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs">
                  <StatusDot tone="accent">Bookings</StatusDot>
                  <StatusDot tone="neutral">Disputes opened</StatusDot>
                </div>
              </div>

              <div className="mt-4 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.dailyActivity} barGap={4}>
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
                      allowDecimals={false}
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
                    <Bar dataKey="disputes" name="Disputes" fill="#a1a1aa" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:col-span-5">
              <h2 className="text-sm font-medium text-[var(--text-primary)]">
                Governance & ops shortcuts
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                All privileged mutations record an audited reason snapshot.
              </p>
              <div className="mt-4 space-y-2.5 text-xs">
                <Link
                  href="/admin/verification"
                  className="flex items-center justify-between rounded-[8px] border border-[var(--border-hairline)] px-4 py-3 hover:bg-[var(--bg-subtle)]/40"
                >
                  <span className="font-medium text-[var(--text-primary)]">
                    KYC verification queue ({summary.counts.pendingKycCount})
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                </Link>
                <Link
                  href="/admin/exceptions"
                  className="flex items-center justify-between rounded-[8px] border border-[var(--border-hairline)] px-4 py-3 hover:bg-[var(--bg-subtle)]/40"
                >
                  <span className="font-medium text-[var(--text-primary)]">
                    Exceptions, DLQ & fraud flags (
                    {summary.counts.openFraudFlagsCount + summary.counts.failedJobsCount})
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                </Link>
                <Link
                  href="/admin/support"
                  className="flex items-center justify-between rounded-[8px] border border-[var(--border-hairline)] px-4 py-3 hover:bg-[var(--bg-subtle)]/40"
                >
                  <span className="font-medium text-[var(--text-primary)]">
                    Disputes, support & reports ({summary.counts.openDisputesCount} open disputes)
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                </Link>
                <Link
                  href="/admin/settings"
                  className="flex items-center justify-between rounded-[8px] border border-[var(--border-hairline)] px-4 py-3 hover:bg-[var(--bg-subtle)]/40"
                >
                  <span className="font-medium text-[var(--text-primary)]">
                    Runtime policies & SLA guardrails
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                </Link>
                <Link
                  href="/admin/audit-log"
                  className="flex items-center justify-between rounded-[8px] border border-[var(--border-hairline)] px-4 py-3 hover:bg-[var(--bg-subtle)]/40"
                >
                  <span className="font-medium text-[var(--text-primary)]">
                    Immutable audit log explorer
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                </Link>
              </div>
            </section>
          </div>

          <section className="mt-6 space-y-3">
            <h2 className="text-base font-medium text-[var(--text-primary)]">
              Priority attention queue ({summary.priorityItems.length})
            </h2>
            {summary.priorityItems.length === 0 ? (
              <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-xs text-[var(--text-secondary)]">
                No urgent unassigned bookings, overdue execution jobs, or stalled outbox events.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                {summary.priorityItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                  >
                    <div>
                      <div className="flex items-center gap-3 font-mono text-xs">
                        <span className="font-medium text-[var(--text-primary)]">{item.code}</span>
                        <span className="text-[var(--text-muted)]">{item.queue}</span>
                      </div>
                      <p className="mt-1 text-sm text-[var(--text-primary)]">{item.title}</p>
                      <p className="text-xs text-[var(--text-secondary)]">{item.detail}</p>
                    </div>
                    <div className="flex items-center gap-4">
                      <StatusDot tone={item.severity === 'CRITICAL' ? 'danger' : 'warning'}>
                        {item.severity}
                      </StatusDot>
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
            )}
          </section>
        </>
      )}
    </WorkspaceShell>
  );
}
