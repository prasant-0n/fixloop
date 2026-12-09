'use client';

import { useCallback, useEffect, useState } from 'react';
import type { BookingDto } from '@fixloop/contracts';
import { CalendarClock } from 'lucide-react';
import {
  Alert,
  DataTable,
  EmptyState,
  MoneyDisplay,
  SkeletonTableRow,
  StatusDot,
  type DataTableColumn,
} from '@fixloop/ui';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { PROVIDER_NAV_GROUPS } from '@/lib/workspace-data';

const COLUMNS: DataTableColumn<BookingDto>[] = [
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
    accessorKey: 'serviceName',
    header: 'Job & locality',
    cell: ({ row }) => (
      <div>
        <div className="text-[13px] font-medium text-[var(--text-primary)]">
          {row.original.serviceName}
        </div>
        <div className="font-mono text-xs text-[var(--text-muted)]">
          {row.original.citySnapshot} PIN {row.original.pincodeSnapshot}
        </div>
      </div>
    ),
  },
  {
    accessorKey: 'assignedTechnicianName',
    header: 'Assigned technician',
    cell: ({ row }) => (
      <span className="font-mono text-xs text-[var(--text-secondary)]">
        {row.original.assignedTechnicianName ?? row.original.assignedTechnicianCode ?? 'Unassigned'}
      </span>
    ),
  },
  {
    accessorKey: 'scheduledDateIst',
    header: 'IST slot',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-secondary)]">
        {row.original.scheduledDateIst} {row.original.scheduledStartLocal}–
        {row.original.scheduledEndLocal} IST
      </span>
    ),
  },
  {
    accessorKey: 'finalTotalInr',
    header: 'Total INR',
    cell: ({ row }) => <MoneyDisplay amount={row.original.finalTotalInr} size="sm" />,
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => (
      <StatusDot
        tone={
          row.original.status === 'COMPLETED'
            ? 'positive'
            : row.original.status === 'CONFIRMED' || row.original.status === 'IN_PROGRESS'
              ? 'accent'
              : 'warning'
        }
      >
        {row.original.status}
      </StatusDot>
    ),
  },
];

export default function ProviderBookingsPage() {
  const [bookings, setBookings] = useState<BookingDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ bookings: BookingDto[] }>('/bookings');
      setBookings(res.bookings.filter((b) => b.organizationId !== null));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load bookings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  return (
    <WorkspaceShell
      title="Organization bookings"
      subtitle="Live IST bookings dispatched across your active service staff"
      requiredRoles={['PROVIDER_MANAGER']}
      navGroups={PROVIDER_NAV_GROUPS}
    >
      {loading ? (
        <div className="space-y-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <SkeletonTableRow />
          <SkeletonTableRow />
        </div>
      ) : error ? (
        <Alert tone="danger">{error}</Alert>
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No organization bookings yet"
          description="Accepted organization quotes and fixed-price dispatches appear here."
        />
      ) : (
        <DataTable columns={COLUMNS} data={bookings} />
      )}
    </WorkspaceShell>
  );
}
