'use client';

import { useState } from 'react';
import { Alert, Button, MoneyDisplay, StatusDot } from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { PROVIDER_NAV_GROUPS } from '@/lib/workspace-data';

interface DispatchBooking {
  id: string;
  code: string;
  title: string;
  locality: string;
  pinCode: string;
  slotIst: string;
  slaMinsLeft: number;
  totalInr: string;
  assignedTechName: string | null;
}

const INITIAL_QUEUE: DispatchBooking[] = [
  {
    id: 'bkg-8821',
    code: 'BKG-8821',
    title: 'Washing machine drain pump stall',
    locality: 'Indiranagar 100ft Rd',
    pinCode: '560038',
    slotIst: 'Today, 16:30 – 18:00 IST',
    slaMinsLeft: 24,
    totalInr: '2100.00',
    assignedTechName: null,
  },
  {
    id: 'bkg-8824',
    code: 'BKG-8824',
    title: 'Split AC cooling & pressure check',
    locality: 'Koramangala 4th Block',
    pinCode: '560034',
    slotIst: 'Tomorrow, 10:00 – 11:30 IST',
    slaMinsLeft: 78,
    totalInr: '1850.00',
    assignedTechName: null,
  },
];

const ORG_TECHNICIANS = [
  {
    id: 'tech-318',
    name: 'Karthik R.',
    code: 'TECH-318',
    pins: ['560034', '560038'],
    slotConflictOnToday1630: false,
    todayLoad: '2 / 4 slots booked',
  },
  {
    id: 'tech-322',
    name: 'Suresh M.',
    code: 'TECH-322',
    pins: ['560038', '560102'],
    slotConflictOnToday1630: true,
    todayLoad: '3 / 4 slots booked (busy 16:00–17:30 IST)',
  },
  {
    id: 'tech-329',
    name: 'Deepak V.',
    code: 'TECH-329',
    pins: ['560034', '560095'],
    slotConflictOnToday1630: false,
    todayLoad: '1 / 4 slots booked',
  },
];

export default function ProviderDispatchBoardPage() {
  const [queue, setQueue] = useState(INITIAL_QUEUE);
  const [selectedId, setSelectedId] = useState(INITIAL_QUEUE[0]!.id);
  const [assigningTechId, setAssigningTechId] = useState<string | null>(null);
  const [conflictAlert, setConflictAlert] = useState<string | null>(null);

  const selected = queue.find((item) => item.id === selectedId) ?? queue[0]!;

  const assignTechnician = async (techId: string, techName: string, hasConflict: boolean) => {
    setConflictAlert(null);
    setAssigningTechId(techId);
    await new Promise((resolve) => setTimeout(resolve, 550));
    setAssigningTechId(null);

    if (hasConflict && selected.id === 'bkg-8821') {
      setConflictAlert(
        `409 BOOKING_SLOT_CONFLICT: ${techName} already holds an overlapping IST reservation between 16:00 and 17:30 IST.`,
      );
      return;
    }

    setQueue((prev) =>
      prev.map((item) =>
        item.id === selected.id ? { ...item, assignedTechName: techName } : item,
      ),
    );
    toast.success(`Assigned ${techName} to ${selected.code}`);
  };

  return (
    <WorkspaceShell
      title="Dispatch board (Controlled Hybrid)"
      subtitle="Assign verified organization technicians cleanly within the 120-minute SLA window"
      requiredRoles={['PROVIDER_MANAGER']}
      navGroups={PROVIDER_NAV_GROUPS}
    >
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: SLA-Sorted Unassigned Queue */}
        <div className="space-y-3 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-[var(--text-primary)]">
              Organization assignment queue
            </h2>
            <span className="font-mono text-xs text-[var(--text-muted)]">Sorted by 120m SLA</span>
          </div>

          <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {queue.map((item) => {
              const active = item.id === selected.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(item.id);
                    setConflictAlert(null);
                  }}
                  className={`flex w-full items-start justify-between gap-4 px-5 py-4 text-left transition-colors ${
                    active ? 'bg-[var(--accent-subtle)]/70' : 'hover:bg-[var(--bg-subtle)]/40'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
                      <span className="font-medium text-[var(--text-primary)]">{item.code}</span>
                      <span className="text-[var(--text-secondary)]">{item.slotIst}</span>
                    </div>
                    <p className="text-sm font-medium text-[var(--text-primary)]">{item.title}</p>
                    <p className="font-mono text-xs text-[var(--text-muted)]">
                      {item.locality} · PIN {item.pinCode}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <MoneyDisplay amount={item.totalInr} size="sm" />
                    <div className="mt-1.5">
                      {item.assignedTechName ? (
                        <StatusDot tone="positive">{item.assignedTechName}</StatusDot>
                      ) : (
                        <StatusDot tone={item.slaMinsLeft <= 30 ? 'danger' : 'warning'}>
                          {item.slaMinsLeft}m SLA left
                        </StatusDot>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Eligible Technicians & Conflict Check */}
        <div className="space-y-4 lg:col-span-6">
          <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
              <div>
                <h2 className="text-sm font-medium text-[var(--text-primary)]">
                  Eligible technicians for {selected.code}
                </h2>
                <p className="font-mono text-xs text-[var(--text-muted)]">
                  {selected.slotIst} · PIN {selected.pinCode}
                </p>
              </div>
              {selected.assignedTechName && (
                <StatusDot tone="positive">Assigned: {selected.assignedTechName}</StatusDot>
              )}
            </div>

            {conflictAlert && (
              <Alert tone="danger" className="mt-4 text-xs">
                {conflictAlert}
              </Alert>
            )}

            <div className="mt-4 divide-y divide-[var(--border-hairline)]">
              {ORG_TECHNICIANS.map((tech) => {
                const pinMatch = tech.pins.includes(selected.pinCode);
                const busy = selected.id === 'bkg-8821' && tech.slotConflictOnToday1630;
                const isAssigned = selected.assignedTechName === tech.name;

                return (
                  <div
                    key={tech.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                  >
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-sm font-medium text-[var(--text-primary)]">
                          {tech.name}
                        </span>
                        <span className="font-mono text-xs text-[var(--text-muted)]">
                          {tech.code}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-[var(--text-secondary)]">
                        PINs {tech.pins.join(', ')} · {tech.todayLoad}
                      </p>
                      <div className="mt-1">
                        {busy ? (
                          <StatusDot tone="danger">Overlapping IST slot</StatusDot>
                        ) : pinMatch ? (
                          <StatusDot tone="positive">Slot clear & PIN matched</StatusDot>
                        ) : (
                          <StatusDot tone="neutral">Outside PIN {selected.pinCode}</StatusDot>
                        )}
                      </div>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant={busy ? 'outline' : isAssigned ? 'secondary' : 'primary'}
                      disabled={assigningTechId !== null || isAssigned}
                      onClick={() => void assignTechnician(tech.id, tech.name, busy)}
                    >
                      {assigningTechId === tech.id
                        ? 'Checking slot...'
                        : isAssigned
                          ? 'Assigned'
                          : busy
                            ? 'Test 409 lock'
                            : 'Assign'}
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </WorkspaceShell>
  );
}
