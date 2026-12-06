'use client';

import { useRouter } from 'next/navigation';
import { DataTable, MoneyDisplay, StatusDot, type DataTableColumn } from '@fixloop/ui';
import { WorkspaceShell } from '@/components/workspace-shell';
import { CUSTOMER_NAV_GROUPS } from '@/lib/workspace-data';

interface BookingSummaryRow {
  id: string;
  code: string;
  title: string;
  provider: string;
  slotIst: string;
  totalInr: string;
  state: 'IN_PROGRESS' | 'COMPLETED';
  note: string;
}

const BOOKING_ROWS: BookingSummaryRow[] = [
  {
    id: 'bkg-8814',
    code: 'BKG-8814',
    title: 'Split AC cooling loss and indoor drain leak',
    provider: 'Karthik R. · CoolCare Workshop',
    slotIst: 'Today, 14:30 – 16:00 IST',
    totalInr: '2650.00',
    state: 'IN_PROGRESS',
    note: 'Change order CO-104 pending',
  },
  {
    id: 'bkg-8702',
    code: 'BKG-8702',
    title: 'Main distribution board MCB replacement',
    provider: 'Karthik R. · CoolCare Workshop',
    slotIst: '22 Nov 2026, 10:00 – 11:30 IST',
    totalInr: '1170.00',
    state: 'COMPLETED',
    note: '30-day warranty active',
  },
];

const COLUMNS: DataTableColumn<BookingSummaryRow>[] = [
  {
    accessorKey: 'code',
    header: 'Booking',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs font-medium tabular-nums">
        {row.original.code}
      </span>
    ),
  },
  {
    accessorKey: 'title',
    header: 'Service & assigned technician',
    cell: ({ row }) => (
      <div>
        <div className="text-[13px] font-medium text-[var(--text-primary)]">
          {row.original.title}
        </div>
        <div className="text-xs text-[var(--text-secondary)]">{row.original.provider}</div>
      </div>
    ),
  },
  {
    accessorKey: 'slotIst',
    header: 'Locked IST slot',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-secondary)]">
        {row.original.slotIst}
      </span>
    ),
  },
  {
    accessorKey: 'totalInr',
    header: 'Authorized INR',
    cell: ({ row }) => <MoneyDisplay amount={row.original.totalInr} size="sm" />,
  },
  {
    accessorKey: 'state',
    header: 'Status',
    cell: ({ row }) =>
      row.original.state === 'IN_PROGRESS' ? (
        <StatusDot tone="warning">{row.original.note}</StatusDot>
      ) : (
        <StatusDot tone="positive">Completed</StatusDot>
      ),
  },
];

export default function CustomerBookingsListPage() {
  const router = useRouter();

  return (
    <WorkspaceShell
      title="Bookings"
      subtitle="Confirmed IST appointments, active work orders, and completion receipts"
      requiredRoles={['CUSTOMER']}
      navGroups={CUSTOMER_NAV_GROUPS}
    >
      <DataTable
        columns={COLUMNS}
        data={BOOKING_ROWS}
        onRowClick={(row) => router.push(`/customer/bookings/${row.id}`)}
      />
    </WorkspaceShell>
  );
}
