'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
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
import { CUSTOMER_NAV_GROUPS } from '@/lib/workspace-data';

function bookingTone(status: BookingDto['status']): 'positive' | 'warning' | 'danger' | 'accent' {
  if (status === 'COMPLETED') return 'positive';
  if (status === 'CONFIRMED' || status === 'IN_PROGRESS') return 'accent';
  if (
    status === 'CANCELLED' ||
    status === 'EXPIRED' ||
    status === 'NO_SHOW' ||
    status === 'FAILED_SERVICE'
  ) {
    return 'danger';
  }
  return 'warning';
}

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
    header: 'Service & assigned specialist',
    cell: ({ row }) => (
      <div>
        <div className="text-[13px] font-medium text-[var(--text-primary)]">
          {row.original.serviceName}
        </div>
        <div className="text-xs text-[var(--text-secondary)]">
          {row.original.assignedTechnicianName ??
            row.original.organizationName ??
            'Awaiting technician assignment'}
        </div>
      </div>
    ),
  },
  {
    accessorKey: 'scheduledDateIst',
    header: 'Locked IST slot',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-secondary)]">
        {row.original.scheduledDateIst} {row.original.scheduledStartLocal}–
        {row.original.scheduledEndLocal} IST
      </span>
    ),
  },
  {
    accessorKey: 'finalTotalInr',
    header: 'Authorized INR',
    cell: ({ row }) => <MoneyDisplay amount={row.original.finalTotalInr} size="sm" />,
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => (
      <StatusDot tone={bookingTone(row.original.status)}>{row.original.status}</StatusDot>
    ),
  },
];

export default function CustomerBookingsPage() {
  const router = useRouter();
  const [bookings, setBookings] = useState<BookingDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ bookings: BookingDto[] }>('/bookings');
      setBookings(res.bookings);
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
      title="Bookings & warranty records"
      subtitle="Slot-locked visits, live check-in OTP verification, and workmanship warranties"
      requiredRoles={['CUSTOMER']}
      navGroups={CUSTOMER_NAV_GROUPS}
    >
      {loading ? (
        <div className="space-y-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <SkeletonTableRow />
          <SkeletonTableRow />
          <SkeletonTableRow />
        </div>
      ) : error ? (
        <Alert tone="danger">{error}</Alert>
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No bookings yet"
          description="Bookings appear here automatically when you accept a specialist quotation or schedule a fixed-price service."
        />
      ) : (
        <DataTable
          columns={COLUMNS}
          data={bookings}
          onRowClick={(row) => router.push(`/customer/bookings/${row.id}`)}
        />
      )}
    </WorkspaceShell>
  );
}
