'use client';

import { useState } from 'react';
import {
  DataTable,
  Input,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  type DataTableColumn,
} from '@fixloop/ui';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ADMIN_NAV_GROUPS } from '@/lib/workspace-data';

interface AuditRow {
  id: string;
  timestampIst: string;
  actor: string;
  action: string;
  entity: string;
  reason: string;
  diffBefore: string;
  diffAfter: string;
}

const AUDIT_LOGS: AuditRow[] = [
  {
    id: 'AUD-704',
    timestampIst: '05 Dec 2026, 14:48 IST',
    actor: 'karthik.r@coolcare.in (TECH-318)',
    action: 'change_order.proposed',
    entity: 'booking/BKG-8814',
    reason: 'Measured 2.4uF open run capacitor during condenser test',
    diffBefore: '{ "effectiveCapInr": "2200.00", "changeOrders": [] }',
    diffAfter:
      '{ "effectiveCapInr": "2200.00", "pendingChangeOrders": [{ "code": "CO-104", "deltaInr": "450.00" }] }',
  },
  {
    id: 'AUD-701',
    timestampIst: '05 Dec 2026, 11:48 IST',
    actor: 'ananya.nair@example.in (CUSTOMER)',
    action: 'quote.accepted_and_slot_locked',
    entity: 'booking/BKG-8814',
    reason: 'Customer accepted QUO-918 with PostgreSQL slot lock',
    diffBefore: '{ "requestStatus": "QUOTED", "addressVisibleToProvider": false }',
    diffAfter:
      '{ "requestStatus": "BOOKED", "addressVisibleToProvider": true, "slot": "14:30-16:00 IST" }',
  },
  {
    id: 'AUD-692',
    timestampIst: '05 Dec 2026, 09:50 IST',
    actor: 'ops.admin@fixloop.in (ADMIN)',
    action: 'kyc.resubmit_requested',
    entity: 'kyc/APP-894',
    reason: 'TRADE_CERT_UNREADABLE: Corner registration number clipped in scan',
    diffBefore: '{ "kycStatus": "PENDING_REVIEW" }',
    diffAfter: '{ "kycStatus": "RESUBMIT_REQUIRED", "reasonCode": "TRADE_CERT_UNREADABLE" }',
  },
];

const COLUMNS: DataTableColumn<AuditRow>[] = [
  {
    accessorKey: 'id',
    header: 'Audit ID',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs font-medium tabular-nums">
        {row.original.id}
      </span>
    ),
  },
  {
    accessorKey: 'timestampIst',
    header: 'Timestamp (IST)',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-secondary)]">
        {row.original.timestampIst}
      </span>
    ),
  },
  {
    accessorKey: 'action',
    header: 'Action',
    cell: ({ row }) => (
      <span className="font-mono text-xs text-[var(--accent-primary)]">{row.original.action}</span>
    ),
  },
  {
    accessorKey: 'entity',
    header: 'Entity',
    cell: ({ row }) => (
      <span className="font-mono text-xs text-[var(--text-primary)]">{row.original.entity}</span>
    ),
  },
  {
    accessorKey: 'actor',
    header: 'Actor',
  },
];

export default function AdminAuditLogPage() {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<AuditRow | null>(null);

  const filtered = AUDIT_LOGS.filter(
    (item) =>
      item.action.toLowerCase().includes(query.toLowerCase()) ||
      item.entity.toLowerCase().includes(query.toLowerCase()) ||
      item.actor.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <WorkspaceShell
      title="Immutable audit log"
      subtitle="Traceable before/after JSON snapshots across IAM, KYC, quotes, and bookings"
      requiredRoles={['ADMIN', 'SUPER_ADMIN']}
      navGroups={ADMIN_NAV_GROUPS}
    >
      <div className="space-y-4">
        <div className="max-w-md">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by action, entity, or actor..."
          />
        </div>

        <DataTable columns={COLUMNS} data={filtered} onRowClick={(row) => setSelected(row)} />
      </div>

      <Sheet open={selected !== null} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent size="lg">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle>
                  {selected.id} · {selected.action}
                </SheetTitle>
                <SheetDescription>
                  {selected.timestampIst} · {selected.actor}
                </SheetDescription>
              </SheetHeader>
              <SheetBody className="space-y-4">
                <div>
                  <p className="text-xs font-medium text-[var(--text-secondary)]">Audit reason</p>
                  <p className="mt-1 text-sm text-[var(--text-primary)]">{selected.reason}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[var(--text-secondary)]">Before state</p>
                  <pre className="mt-1.5 overflow-x-auto rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 font-mono text-xs text-[var(--text-secondary)]">
                    {selected.diffBefore}
                  </pre>
                </div>
                <div>
                  <p className="text-xs font-medium text-[var(--text-secondary)]">After state</p>
                  <pre className="mt-1.5 overflow-x-auto rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 font-mono text-xs text-[var(--text-primary)]">
                    {selected.diffAfter}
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
