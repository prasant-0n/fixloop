'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Plus, Wrench } from 'lucide-react';
import { Button, DataTable, MoneyDisplay, StatusDot, type DataTableColumn } from '@fixloop/ui';
import { WorkspaceShell } from '@/components/workspace-shell';
import { CUSTOMER_NAV_GROUPS, SAMPLE_REQUESTS } from '@/lib/workspace-data';

type RequestRow = (typeof SAMPLE_REQUESTS)[number];

const REQUEST_COLUMNS: DataTableColumn<RequestRow>[] = [
  {
    accessorKey: 'code',
    header: 'Request',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs font-medium tabular-nums text-[var(--text-primary)]">
        {row.original.code}
      </span>
    ),
  },
  {
    accessorKey: 'title',
    header: 'Fault summary',
    cell: ({ row }) => (
      <div>
        <div className="text-[13px] font-medium text-[var(--text-primary)]">
          {row.original.title}
        </div>
        <div className="font-mono text-xs text-[var(--text-muted)]">
          {row.original.category} · PIN {row.original.pinCode}
        </div>
      </div>
    ),
  },
  {
    accessorKey: 'preferredWindowIst',
    header: 'IST window',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-secondary)]">
        {row.original.preferredWindowIst}
      </span>
    ),
  },
  {
    accessorKey: 'status',
    header: 'State',
    cell: ({ row }) =>
      row.original.status === 'QUOTED' ? (
        <StatusDot tone="warning">{row.original.quotesCount} quotes ready</StatusDot>
      ) : (
        <StatusDot tone="accent">{row.original.quotesCount} quote received</StatusDot>
      ),
  },
];

export default function CustomerDashboardPage() {
  const router = useRouter();

  return (
    <WorkspaceShell
      title="Customer operations"
      subtitle="Repair requests, itemized quotations, and locked IST appointments"
      requiredRoles={['CUSTOMER']}
      navGroups={CUSTOMER_NAV_GROUPS}
      headerMeta={
        <Button asChild size="sm">
          <Link href="/customer/requests/new">
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            New repair request
          </Link>
        </Button>
      }
    >
      {/* Flush Segmented KPI Strip */}
      <div className="grid grid-cols-2 divide-x divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] sm:grid-cols-4 sm:divide-y-0">
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-secondary)]">Open requests</p>
          <p className="mt-1.5 font-mono text-2xl font-medium leading-none tabular-nums text-[var(--text-primary)]">
            2
          </p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">Addresses masked pre-booking</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-secondary)]">Quotations awaiting review</p>
          <p className="mt-1.5 font-mono text-2xl font-medium leading-none tabular-nums text-[var(--text-primary)]">
            3
          </p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">REQ-2041 expires in 03h 42m</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-secondary)]">Active booking</p>
          <p className="mt-1.5 font-mono text-2xl font-medium leading-none tabular-nums text-[var(--text-primary)]">
            1
          </p>
          <p className="mt-2 text-xs text-[var(--status-warning)]">CO-104 approval pending</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-[var(--text-secondary)]">Protected estimate total</p>
          <div className="mt-1.5">
            <MoneyDisplay amount="2200.00" size="lg" />
          </div>
          <p className="mt-1.5 text-xs text-[var(--text-muted)]">30-day warranty norm</p>
        </div>
      </div>

      {/* Master-Detail Attention Split */}
      <div className="mt-8 grid gap-6 lg:grid-cols-12">
        <section className="space-y-3 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-medium text-[var(--text-primary)]">
                Recent service requests
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Select a request to compare itemized quotes side by side.
              </p>
            </div>
            <Link
              href="/customer/requests"
              className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
            >
              View all
            </Link>
          </div>

          <DataTable
            variant="framed"
            columns={REQUEST_COLUMNS}
            data={SAMPLE_REQUESTS}
            onRowClick={(row) => router.push(`/customer/requests/${row.id}`)}
          />
        </section>

        <aside className="space-y-3 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-medium text-[var(--text-primary)]">
              Pending action items
            </h2>
            <span className="font-mono text-xs text-[var(--text-muted)]">2 items</span>
          </div>

          <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            <div className="p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-[var(--text-muted)]">
                  BKG-8814 · CO-104
                </span>
                <StatusDot tone="warning">Change order pending</StatusDot>
              </div>
              <p className="mt-2 text-sm font-medium text-[var(--text-primary)]">
                Karthik R. requested outdoor capacitor replacement
              </p>
              <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                Field work pauses on spare replacement until you explicitly approve or decline{' '}
                <MoneyDisplay amount="450.00" size="sm" delta />.
              </p>
              <div className="mt-4">
                <Button asChild size="sm">
                  <Link href="/customer/bookings/bkg-8814">
                    Inspect booking & change order
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </Link>
                </Button>
              </div>
            </div>

            <div className="p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-[var(--text-muted)]">REQ-2041</span>
                <StatusDot tone="accent">3 quotes ready</StatusDot>
              </div>
              <p className="mt-2 text-sm font-medium text-[var(--text-primary)]">
                Compare workshop estimates from INR 2,200.00
              </p>
              <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                Earliest conflict-free IST window starts Today 14:30 – 16:00 IST in PIN 560034.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link href="/customer/requests/req-2041">Compare 3 quotes</Link>
                </Button>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/customer/requests/new">
                    <Wrench className="h-3.5 w-3.5" strokeWidth={1.5} />
                    New request
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </WorkspaceShell>
  );
}
