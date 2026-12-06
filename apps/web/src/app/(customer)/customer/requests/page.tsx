'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import {
  Button,
  DataTable,
  StatusDot,
  Tabs,
  TabsList,
  TabsTrigger,
  type DataTableColumn,
} from '@fixloop/ui';
import { WorkspaceShell } from '@/components/workspace-shell';
import { CUSTOMER_NAV_GROUPS, SAMPLE_REQUESTS } from '@/lib/workspace-data';

type RequestRow = (typeof SAMPLE_REQUESTS)[number];

const COLUMNS: DataTableColumn<RequestRow>[] = [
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
          {row.original.locality} · PIN {row.original.pinCode}
        </div>
      </div>
    ),
  },
  {
    accessorKey: 'submittedIst',
    header: 'Submitted',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-secondary)]">
        {row.original.submittedIst}
      </span>
    ),
  },
  {
    accessorKey: 'status',
    header: 'Quoting state',
    cell: ({ row }) =>
      row.original.status === 'QUOTED' ? (
        <StatusDot tone="warning">{row.original.quotesCount} quotes ready</StatusDot>
      ) : (
        <StatusDot tone="accent">{row.original.quotesCount} quote received</StatusDot>
      ),
  },
];

export default function CustomerRequestsPage() {
  const router = useRouter();
  const [filter, setFilter] = useState('all');

  const filtered = SAMPLE_REQUESTS.filter((item) => {
    if (filter === 'quoted') return item.status === 'QUOTED';
    if (filter === 'open') return item.status === 'OPEN';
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs value={filter} onValueChange={setFilter}>
            <TabsList>
              <TabsTrigger value="all">All ({SAMPLE_REQUESTS.length})</TabsTrigger>
              <TabsTrigger value="quoted">Quotes ready</TabsTrigger>
              <TabsTrigger value="open">Open intake</TabsTrigger>
            </TabsList>
          </Tabs>
          <Button asChild variant="outline" size="sm" className="xl:hidden">
            <Link href="/customer/requests/new">New request</Link>
          </Button>
        </div>

        <DataTable
          columns={COLUMNS}
          data={filtered}
          onRowClick={(row) => router.push(`/customer/requests/${row.id}`)}
        />
      </div>
    </WorkspaceShell>
  );
}
