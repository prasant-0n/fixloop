'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AuditLogEntryDto } from '@fixloop/contracts';
import {
  Alert,
  Button,
  DataTable,
  Input,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SkeletonSplitPane,
  type DataTableColumn,
} from '@fixloop/ui';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { ADMIN_NAV_GROUPS } from '@/lib/workspace-data';

function formatIst(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const COLUMNS: DataTableColumn<AuditLogEntryDto>[] = [
  {
    accessorKey: 'createdAt',
    header: 'Timestamp (IST)',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-secondary)]">
        {formatIst(row.original.createdAt)}
      </span>
    ),
  },
  {
    accessorKey: 'action',
    header: 'Action',
    cell: ({ row }) => (
      <span className="font-mono text-xs font-medium text-[var(--accent-primary)]">
        {row.original.action}
      </span>
    ),
  },
  {
    accessorKey: 'entityType',
    header: 'Entity',
    cell: ({ row }) => (
      <span className="font-mono text-xs text-[var(--text-primary)]">
        {row.original.entityType}/{row.original.entityId.slice(0, 12)}
      </span>
    ),
  },
  {
    accessorKey: 'actorDisplay',
    header: 'Actor',
  },
];

export default function AdminAuditLogPage() {
  const [query, setQuery] = useState('');
  const [entries, setEntries] = useState<AuditLogEntryDto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AuditLogEntryDto | null>(null);

  const loadLogs = useCallback(async (searchQuery: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ limit: '30' });
      if (searchQuery.trim()) qs.set('q', searchQuery.trim());
      const res = await apiRequest<{ entries: AuditLogEntryDto[]; nextCursor: string | null }>(
        `/admin/audit-logs?${qs.toString()}`,
      );
      setEntries(res.entries);
      setNextCursor(res.nextCursor);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load audit logs');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLogs('');
  }, [loadLogs]);

  const handleLoadMore = async () => {
    if (!nextCursor) return;
    setLoadingMore(true);
    try {
      const qs = new URLSearchParams({ limit: '30', cursor: nextCursor });
      if (query.trim()) qs.set('q', query.trim());
      const res = await apiRequest<{ entries: AuditLogEntryDto[]; nextCursor: string | null }>(
        `/admin/audit-logs?${qs.toString()}`,
      );
      setEntries((prev) => [...prev, ...res.entries]);
      setNextCursor(res.nextCursor);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to paginate audit logs');
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <WorkspaceShell
      title="Immutable audit log"
      subtitle="Traceable before/after JSON snapshots across IAM, KYC, policies, disputes, and queue retries"
      requiredRoles={['ADMIN', 'SUPER_ADMIN', 'MODERATOR', 'SUPPORT_AGENT']}
      navGroups={ADMIN_NAV_GROUPS}
    >
      {error && <Alert tone="danger">{error}</Alert>}

      <div className="space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadLogs(query);
          }}
          className="flex max-w-lg gap-2"
        >
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by action, entity type, entity ID, or reason..."
          />
          <Button type="submit" size="sm" variant="outline">
            Search
          </Button>
        </form>

        {loading ? (
          <SkeletonSplitPane />
        ) : (
          <>
            <DataTable columns={COLUMNS} data={entries} onRowClick={(row) => setSelected(row)} />
            {nextCursor && (
              <div className="flex justify-center pt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={loadingMore}
                  onClick={() => void handleLoadMore()}
                >
                  {loadingMore ? 'Loading...' : 'Load older audit entries'}
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      <Sheet open={selected !== null} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent size="lg">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle>{selected.action}</SheetTitle>
                <SheetDescription>
                  {formatIst(selected.createdAt)} IST · {selected.actorDisplay}
                </SheetDescription>
              </SheetHeader>
              <SheetBody className="space-y-4">
                <div>
                  <p className="text-xs font-medium text-[var(--text-secondary)]">Correlation ID</p>
                  <p className="mt-1 font-mono text-xs text-[var(--text-primary)]">
                    {selected.requestId}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[var(--text-secondary)]">Audit reason</p>
                  <p className="mt-1 text-sm text-[var(--text-primary)]">
                    {selected.reason ?? '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[var(--text-secondary)]">Before state</p>
                  <pre className="mt-1.5 overflow-x-auto rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 font-mono text-xs text-[var(--text-secondary)]">
                    {JSON.stringify(selected.oldValue, null, 2)}
                  </pre>
                </div>
                <div>
                  <p className="text-xs font-medium text-[var(--text-secondary)]">After state</p>
                  <pre className="mt-1.5 overflow-x-auto rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 font-mono text-xs text-[var(--text-primary)]">
                    {JSON.stringify(selected.newValue, null, 2)}
                  </pre>
                </div>
              </SheetBody>
            </>
          )}
        </SheetContent>
      </Sheet>
    </WorkspaceShell>
  );
}
