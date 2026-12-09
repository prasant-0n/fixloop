'use client';

import { useCallback, useEffect, useState } from 'react';
import type { FraudFlagDto, OpsExceptionItemDto } from '@fixloop/contracts';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import {
  Alert,
  Button,
  DataTable,
  Input,
  Label,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SkeletonSplitPane,
  StatusDot,
  Textarea,
  type DataTableColumn,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { ADMIN_NAV_GROUPS } from '@/lib/workspace-data';

function formatIst(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const COLUMNS: DataTableColumn<OpsExceptionItemDto>[] = [
  {
    accessorKey: 'code',
    header: 'Ref',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs font-medium tabular-nums">
        {row.original.code}
      </span>
    ),
  },
  {
    accessorKey: 'title',
    header: 'Exception',
    cell: ({ row }) => (
      <div>
        <div className="text-[13px] font-medium text-[var(--text-primary)]">
          {row.original.title}
        </div>
        <div className="text-xs text-[var(--text-secondary)]">{row.original.detail}</div>
      </div>
    ),
  },
  {
    accessorKey: 'createdAt',
    header: 'Observed (IST)',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-secondary)]">
        {formatIst(row.original.createdAt)}
      </span>
    ),
  },
  {
    id: 'state',
    header: 'Queue',
    cell: ({ row }) => (
      <StatusDot tone={row.original.bucket === 'dlq' ? 'danger' : 'warning'}>
        {row.original.bucket.toUpperCase()}
      </StatusDot>
    ),
  },
];

export default function AdminExceptionsPage() {
  const [bucket, setBucket] = useState<'all' | OpsExceptionItemDto['bucket']>('all');
  const [exceptions, setExceptions] = useState<OpsExceptionItemDto[]>([]);
  const [fraudFlags, setFraudFlags] = useState<FraudFlagDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeItem, setActiveItem] = useState<OpsExceptionItemDto | null>(null);
  const [retryReason, setRetryReason] = useState('');
  const [retrying, setRetrying] = useState(false);

  const [flagReasons, setFlagReasons] = useState<Record<string, string>>({});
  const [decidingFlagId, setDecidingFlagId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [opsRes, fraudRes] = await Promise.all([
        apiRequest<{ exceptions: OpsExceptionItemDto[] }>('/admin/ops/queues'),
        apiRequest<{ flags: FraudFlagDto[] }>('/admin/fraud-flags'),
      ]);
      setExceptions(opsRes.exceptions);
      setFraudFlags(fraudRes.flags);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load exception queues');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const rows = bucket === 'all' ? exceptions : exceptions.filter((e) => e.bucket === bucket);

  const handleRetryDlq = async () => {
    if (!activeItem || retryReason.trim().length < 10) return;
    setRetrying(true);
    try {
      await apiRequest(`/admin/queues/failed-jobs/${activeItem.entityId}/retry`, {
        method: 'POST',
        body: JSON.stringify({ reason: retryReason.trim() }),
      });
      toast.success(`Re-queued ${activeItem.code} for worker processing`);
      setActiveItem(null);
      setRetryReason('');
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Retry failed');
    } finally {
      setRetrying(false);
    }
  };

  const handleDecideFlag = async (
    flag: FraudFlagDto,
    status: 'CONFIRMED' | 'DISMISSED' | 'ACCOUNT_RESTRICTED',
  ) => {
    const reason = (flagReasons[flag.id] ?? '').trim();
    if (reason.length < 10) {
      toast.error('Audit decision reason must be at least 10 characters');
      return;
    }
    setDecidingFlagId(flag.id);
    try {
      const updated = await apiRequest<FraudFlagDto>(`/admin/fraud-flags/${flag.id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ status, reason }),
      });
      setFraudFlags((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      toast.success(`Fraud flag marked ${updated.status}`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to apply fraud decision');
    } finally {
      setDecidingFlagId(null);
    }
  };

  return (
    <WorkspaceShell
      title="Booking exceptions, DLQ & fraud rules"
      subtitle="Live SLA breaches, overdue jobs, failed outbox relays, and deterministic anti-abuse flags"
      requiredRoles={['ADMIN', 'SUPER_ADMIN', 'MODERATOR']}
      navGroups={ADMIN_NAV_GROUPS}
      headerMeta={
        <Button type="button" size="sm" variant="outline" onClick={() => void loadData()}>
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
          Refresh signals
        </Button>
      }
    >
      {error && <Alert tone="danger">{error}</Alert>}

      {loading ? (
        <SkeletonSplitPane />
      ) : (
        <div className="space-y-8">
          <div className="space-y-4">
            <div
              role="group"
              aria-label="Filter exception queue"
              className="inline-flex flex-wrap gap-1 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1"
            >
              {(
                [
                  ['all', `All (${exceptions.length})`],
                  [
                    'unassigned',
                    `Unassigned (${exceptions.filter((e) => e.bucket === 'unassigned').length})`,
                  ],
                  [
                    'overdue',
                    `Overdue (${exceptions.filter((e) => e.bucket === 'overdue').length})`,
                  ],
                  [
                    'noshow',
                    `No-shows (${exceptions.filter((e) => e.bucket === 'noshow').length})`,
                  ],
                  ['dlq', `Failed / DLQ (${exceptions.filter((e) => e.bucket === 'dlq').length})`],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  aria-pressed={bucket === val}
                  onClick={() => setBucket(val)}
                  className={`rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors ${
                    bucket === val
                      ? 'bg-[var(--accent-primary)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <DataTable columns={COLUMNS} data={rows} onRowClick={(row) => setActiveItem(row)} />
          </div>

          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[var(--status-danger)]" strokeWidth={1.5} />
              <h2 className="text-base font-medium text-[var(--text-primary)]">
                Deterministic fraud & abuse flags ({fraudFlags.length})
              </h2>
            </div>

            {fraudFlags.length === 0 ? (
              <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-xs text-[var(--text-secondary)]">
                No accounts have exceeded configured auth-failure, repeated-cancellation, or spam
                request thresholds.
              </div>
            ) : (
              <div className="space-y-3">
                {fraudFlags.map((flag) => (
                  <div
                    key={flag.id}
                    className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-mono">
                        <span className="font-medium text-[var(--text-primary)]">
                          {flag.ruleKey}
                        </span>
                        <StatusDot
                          tone={
                            flag.status === 'OPEN'
                              ? 'danger'
                              : flag.status === 'DISMISSED'
                                ? 'neutral'
                                : 'warning'
                          }
                        >
                          {flag.status}
                        </StatusDot>
                        <span className="text-[var(--text-muted)]">{flag.severity}</span>
                      </div>
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">
                        {formatIst(flag.updatedAt)} IST
                      </span>
                    </div>
                    <p className="mt-1.5 font-medium text-[var(--text-primary)]">
                      Subject: {flag.subjectUserDisplay}
                    </p>
                    <p className="mt-1 text-[var(--text-secondary)]">{flag.evidenceSummary}</p>

                    {flag.decisionNote && (
                      <p className="mt-2 rounded-[6px] bg-[var(--bg-subtle)]/50 px-3 py-2 text-[var(--text-secondary)]">
                        Decision note: {flag.decisionNote}
                      </p>
                    )}

                    {flag.status === 'OPEN' && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] pt-3">
                        <div className="min-w-[240px] flex-1">
                          <Input
                            value={flagReasons[flag.id] ?? ''}
                            onChange={(e) =>
                              setFlagReasons((prev) => ({ ...prev, [flag.id]: e.target.value }))
                            }
                            placeholder="Mandatory audit reason (min 10 chars)..."
                            className="h-8 text-xs"
                          />
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          disabled={decidingFlagId === flag.id}
                          onClick={() => void handleDecideFlag(flag, 'ACCOUNT_RESTRICTED')}
                        >
                          Suspend account
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={decidingFlagId === flag.id}
                          onClick={() => void handleDecideFlag(flag, 'CONFIRMED')}
                        >
                          Confirm flag
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={decidingFlagId === flag.id}
                          onClick={() => void handleDecideFlag(flag, 'DISMISSED')}
                        >
                          Dismiss
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <Sheet
        open={activeItem !== null}
        onOpenChange={(o) => {
          if (!o) {
            setActiveItem(null);
            setRetryReason('');
          }
        }}
      >
        <SheetContent>
          {activeItem && (
            <>
              <SheetHeader>
                <SheetTitle>
                  {activeItem.code} · {activeItem.title}
                </SheetTitle>
                <SheetDescription>{activeItem.detail}</SheetDescription>
              </SheetHeader>
              <SheetBody className="space-y-4">
                <div>
                  <p className="text-xs font-medium text-[var(--text-secondary)]">
                    Structured payload snapshot
                  </p>
                  <pre className="mt-2 overflow-x-auto rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 font-mono text-xs text-[var(--text-primary)]">
                    {JSON.stringify(activeItem.payload, null, 2)}
                  </pre>
                </div>

                {activeItem.retryable && (
                  <div className="space-y-1.5">
                    <Label htmlFor="retry-reason">
                      Mandatory retry audit reason (min 10 chars)
                    </Label>
                    <Textarea
                      id="retry-reason"
                      value={retryReason}
                      onChange={(e) => setRetryReason(e.target.value)}
                      placeholder="Explain root cause or transient downstream recovery..."
                    />
                  </div>
                )}
              </SheetBody>
              <SheetFooter>
                <Button type="button" variant="outline" onClick={() => setActiveItem(null)}>
                  Close
                </Button>
                {activeItem.retryable && (
                  <Button
                    type="button"
                    disabled={retrying || retryReason.trim().length < 10}
                    onClick={() => void handleRetryDlq()}
                  >
                    {retrying ? 'Re-queuing...' : 'Retry failed event'}
                  </Button>
                )}
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
    </WorkspaceShell>
  );
}
