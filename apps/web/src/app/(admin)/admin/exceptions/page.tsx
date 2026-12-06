'use client';

import { useState } from 'react';
import {
  Button,
  DataTable,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  StatusDot,
  Tabs,
  TabsList,
  TabsTrigger,
  type DataTableColumn,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ADMIN_NAV_GROUPS } from '@/lib/workspace-data';

interface ExceptionItem {
  id: string;
  code: string;
  bucket: 'unassigned' | 'overdue' | 'noshow' | 'dlq';
  title: string;
  detail: string;
  ageIst: string;
  payload: string;
}

const EXCEPTIONS: ExceptionItem[] = [
  {
    id: 'e1',
    code: 'EXC-412',
    bucket: 'unassigned',
    title: 'BKG-8821 unassigned near 120m SLA limit',
    detail: 'CoolCare Workshop (ORG-104) · 24m remaining before SLA breach',
    ageIst: '96m elapsed',
    payload: '{ "bookingCode": "BKG-8821", "org": "ORG-104", "pin": "560038" }',
  },
  {
    id: 'e2',
    code: 'EXC-409',
    bucket: 'overdue',
    title: 'BKG-8790 slot passed without after-work evidence',
    detail: 'Window 11:00–12:30 IST ended 45m ago; check-in verified',
    ageIst: '45m overdue',
    payload: '{ "bookingCode": "BKG-8790", "tech": "TECH-209", "state": "IN_PROGRESS" }',
  },
  {
    id: 'e3',
    code: 'EXC-401',
    bucket: 'noshow',
    title: 'Technician withdrawal escalation on BKG-8755',
    detail: 'Requires manual dispatch or fee-free customer slot transfer',
    ageIst: '18m ago',
    payload: '{ "bookingCode": "BKG-8755", "reason": "Vehicle breakdown" }',
  },
  {
    id: 'e4',
    code: 'DLQ-019',
    bucket: 'dlq',
    title: 'BullMQ job notification.sms.otp_relay failed',
    detail: 'Transient gateway timeout after 3 exponential backoff attempts',
    ageIst: '12m ago',
    payload:
      '{ "queue": "notifications", "jobId": "19402", "error": "ETIMEDOUT sms-gateway.local:443" }',
  },
];

const COLUMNS: DataTableColumn<ExceptionItem>[] = [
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
    accessorKey: 'ageIst',
    header: 'Age (IST)',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs tabular-nums text-[var(--status-danger)]">
        {row.original.ageIst}
      </span>
    ),
  },
  {
    id: 'state',
    header: 'Queue',
    cell: ({ row }) => <StatusDot tone="danger">{row.original.bucket.toUpperCase()}</StatusDot>,
  },
];

export default function AdminExceptionsPage() {
  const [bucket, setBucket] = useState<'all' | ExceptionItem['bucket']>('all');
  const [activeItem, setActiveItem] = useState<ExceptionItem | null>(null);

  const rows = bucket === 'all' ? EXCEPTIONS : EXCEPTIONS.filter((e) => e.bucket === bucket);

  return (
    <WorkspaceShell
      title="Booking exceptions & BullMQ DLQ"
      subtitle="SLA breaches, overdue completions, withdrawals, and failed background jobs"
      requiredRoles={['ADMIN', 'SUPER_ADMIN', 'MODERATOR']}
      navGroups={ADMIN_NAV_GROUPS}
    >
      <div className="space-y-4">
        <Tabs value={bucket} onValueChange={(v) => setBucket(v as typeof bucket)}>
          <TabsList>
            <TabsTrigger value="all">All ({EXCEPTIONS.length})</TabsTrigger>
            <TabsTrigger value="unassigned">Unassigned &gt; SLA</TabsTrigger>
            <TabsTrigger value="overdue">Overdue completion</TabsTrigger>
            <TabsTrigger value="noshow">No-shows &amp; withdrawals</TabsTrigger>
            <TabsTrigger value="dlq">Dead-letter BullMQ</TabsTrigger>
          </TabsList>
        </Tabs>

        <DataTable columns={COLUMNS} data={rows} onRowClick={(row) => setActiveItem(row)} />
      </div>

      <Sheet open={activeItem !== null} onOpenChange={(o) => !o && setActiveItem(null)}>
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
                    {activeItem.payload}
                  </pre>
                </div>
              </SheetBody>
              <SheetFooter>
                <Button type="button" variant="outline" onClick={() => setActiveItem(null)}>
                  Close
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    toast.success(
                      activeItem.bucket === 'dlq'
                        ? `Re-queued BullMQ job ${activeItem.code}`
                        : `Escalation acknowledged for ${activeItem.code}`,
                    );
                    setActiveItem(null);
                  }}
                >
                  {activeItem.bucket === 'dlq' ? 'Retry BullMQ job' : 'Mark escalated'}
                </Button>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
    </WorkspaceShell>
  );
}
