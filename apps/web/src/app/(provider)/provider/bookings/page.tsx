'use client';

import { DataTable, MoneyDisplay, StatusDot, type DataTableColumn } from '@fixloop/ui';
import { WorkspaceShell } from '@/components/workspace-shell';
import { PROVIDER_NAV_GROUPS } from '@/lib/workspace-data';

interface OrgBookingRow {
  code: string;
  title: string;
  technician: string;
  slotIst: string;
  totalInr: string;
  state: 'IN_PROGRESS' | 'ASSIGNED' | 'COMPLETED';
}

const ORG_BOOKINGS: OrgBookingRow[] = [
  {
    code: 'BKG-8814',
    title: 'Split AC cooling loss · Koramangala 560034',
    technician: 'Karthik R. (TECH-318)',
    slotIst: 'Today, 14:30 – 16:00 IST',
    totalInr: '2650.00',
    state: 'IN_PROGRESS',
  },
  {
    code: 'BKG-8819',
    title: 'Washing machine inlet solenoid · HSR 560102',
    technician: 'Suresh M. (TECH-322)',
    slotIst: 'Today, 17:00 – 18:30 IST',
    totalInr: '1180.00',
    state: 'ASSIGNED',
  },
  {
    code: 'BKG-8809',
    title: 'MCB tripping under geyser load · Indiranagar 560038',
    technician: 'Karthik R. (TECH-318)',
    slotIst: 'Today, 09:30 – 11:00 IST',
    totalInr: '1450.00',
    state: 'COMPLETED',
  },
];

const COLUMNS: DataTableColumn<OrgBookingRow>[] = [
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
    header: 'Job & locality',
  },
  {
    accessorKey: 'technician',
    header: 'Assigned technician',
    cell: ({ row }) => (
      <span className="font-mono text-xs text-[var(--text-secondary)]">
        {row.original.technician}
      </span>
    ),
  },
  {
    accessorKey: 'slotIst',
    header: 'IST slot',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-secondary)]">
        {row.original.slotIst}
      </span>
    ),
  },
  {
    accessorKey: 'totalInr',
    header: 'Total INR',
    cell: ({ row }) => <MoneyDisplay amount={row.original.totalInr} size="sm" />,
  },
  {
    accessorKey: 'state',
    header: 'State',
    cell: ({ row }) => (
      <StatusDot
        tone={
          row.original.state === 'COMPLETED'
            ? 'positive'
            : row.original.state === 'IN_PROGRESS'
              ? 'warning'
              : 'accent'
        }
      >
        {row.original.state === 'COMPLETED'
          ? 'Completed'
          : row.original.state === 'IN_PROGRESS'
            ? 'In progress'
            : 'Assigned'}
      </StatusDot>
    ),
  },
];

export default function ProviderBookingsPage() {
  return (
    <WorkspaceShell
      title="Organization bookings"
      subtitle="Confirmed CoolCare Workshop (`ORG-104`) appointments and completion logs"
      requiredRoles={['PROVIDER_MANAGER']}
      navGroups={PROVIDER_NAV_GROUPS}
    >
      <DataTable columns={COLUMNS} data={ORG_BOOKINGS} />
    </WorkspaceShell>
  );
}
