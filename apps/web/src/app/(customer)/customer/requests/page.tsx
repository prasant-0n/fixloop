'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { RepairRequestDto } from '@fixloop/contracts';
import { FileText, Plus } from 'lucide-react';
import {
  Button,
  DataTable,
  EmptyState,
  Skeleton,
  StatusDot,
  type DataTableColumn,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { CUSTOMER_NAV_GROUPS } from '@/lib/workspace-data';

const COLUMNS: DataTableColumn<RepairRequestDto>[] = [
  {
    accessorKey: 'code',
    header: 'Request ID',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs font-medium tabular-nums">
        {row.original.code}
      </span>
    ),
  },
  {
    accessorKey: 'title',
    header: 'Issue & locality',
    cell: ({ row }) => (
      <div>
        <div className="text-[13px] font-medium text-[var(--text-primary)]">
          {row.original.title}
        </div>
        <div className="font-mono text-xs text-[var(--text-muted)]">
          {row.original.citySnapshot} · PIN {row.original.pincodeSnapshot}
        </div>
      </div>
    ),
  },
  {
    accessorKey: 'preferredDateIst',
    header: 'Preferred IST',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-secondary)]">
        {row.original.preferredDateIst} {row.original.preferredStartLocal}–
        {row.original.preferredEndLocal}
      </span>
    ),
  },
  {
    accessorKey: 'status',
    header: 'Lifecycle status',
    cell: ({ row }) => {
      const s = row.original.status;
      const tone =
        s === 'BOOKED'
          ? 'positive'
          : s === 'CANCELLED' || s === 'EXPIRED'
            ? 'danger'
            : s === 'QUOTED'
              ? 'warning'
              : 'accent';
      return (
        <StatusDot tone={tone}>
          {s} ({row.original.candidatesOfferedCount} matched)
        </StatusDot>
      );
    },
  },
];

export default function CustomerRequestsPage() {
  const router = useRouter();
  const [requests, setRequests] = useState<RepairRequestDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{ requests: RepairRequestDto[] }>('/repair-requests');
      setRequests(data.requests);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to load repair requests');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const filtered = requests.filter((item) => {
    if (filter === 'quoted') return item.status === 'QUOTED';
    if (filter === 'open') return item.status === 'OPEN_FOR_QUOTES' || item.status === 'DRAFT';
    return true;
  });

  return (
    <WorkspaceShell
      title="Service requests"
      subtitle="Track masked intake requests and review comparable workshop quotations"
      requiredRoles={['CUSTOMER']}
      navGroups={CUSTOMER_NAV_GROUPS}
      headerMeta={
        <Button asChild size="sm">
          <Link href="/customer/requests/new">
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            New request
          </Link>
        </Button>
      }
    >
      <div className="space-y-4">
        <div
          role="group"
          aria-label="Filter repair requests"
          className="inline-flex gap-1 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1"
        >
          {(
            [
              ['all', `All requests (${requests.length})`],
              ['open', 'Open / draft'],
              ['quoted', 'Quoted'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              aria-pressed={filter === val}
              onClick={() => setFilter(val)}
              className={`rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors ${
                filter === val
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="space-y-2.5" aria-hidden="true">
            <Skeleton className="h-14 w-full rounded-[8px]" />
            <Skeleton className="h-48 w-full rounded-[12px]" />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No repair requests found"
            description="Create a structured repair request with your 6-digit PIN code to match KYC-verified specialists."
            action={
              <Button asChild size="sm">
                <Link href="/customer/requests/new">Create repair request</Link>
              </Button>
            }
          />
        ) : (
          <DataTable
            columns={COLUMNS}
            data={filtered}
            onRowClick={(row) => router.push(`/customer/requests/${row.id}`)}
          />
        )}
      </div>
    </WorkspaceShell>
  );
}
