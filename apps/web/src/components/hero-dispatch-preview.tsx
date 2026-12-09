'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Calendar, MapPin, Shield } from 'lucide-react';
import { MoneyDisplay, StatusDot } from '@fixloop/ui';

interface SampleDispatchScenario {
  id: string;
  label: string;
  requestCode: string;
  title: string;
  locality: string;
  slot: string;
  providerName: string;
  providerType: string;
  techHref: string;
  warrantyDays: number;
  lineItems: ReadonlyArray<{ label: string; amount: string }>;
  totalInr: string;
}

const SCENARIOS: ReadonlyArray<SampleDispatchScenario> = [
  {
    id: 'ac',
    label: 'AC & HVAC',
    requestCode: 'REQ-2041',
    title: 'Split AC indoor unit water leak and coil service',
    locality: 'Koramangala · 560034',
    slot: 'Today, 14:30 – 16:00 IST',
    providerName: 'Raghavendra Cooling Works',
    providerType: 'Verified provider org',
    techHref: '/technicians/tech-318',
    warrantyDays: 30,
    lineItems: [
      { label: 'Inspection and drain line flush', amount: '350.00' },
      { label: 'Jet-pump coil cleaning labour', amount: '650.00' },
      { label: 'Condensate pipe clamp replacement', amount: '150.00' },
    ],
    totalInr: '1150.00',
  },
  {
    id: 'electrical',
    label: 'Electrical',
    requestCode: 'REQ-2048',
    title: 'Main distribution board MCB tripping under geyser load',
    locality: 'Indiranagar · 560038',
    slot: 'Tomorrow, 10:00 – 11:30 IST',
    providerName: 'Karthik M.',
    providerType: 'Independent technician',
    techHref: '/technicians/tech-318',
    warrantyDays: 30,
    lineItems: [
      { label: 'Load test and fault isolation', amount: '300.00' },
      { label: '25A Type-C MCB replacement labour', amount: '450.00' },
      { label: 'IS-certified 25A MCB unit', amount: '420.00' },
    ],
    totalInr: '1170.00',
  },
  {
    id: 'plumbing',
    label: 'Plumbing',
    requestCode: 'REQ-2053',
    title: 'Concealed bathroom mixer cartridge leak',
    locality: 'HSR Layout · 560102',
    slot: 'Today, 17:00 – 18:15 IST',
    providerName: 'Kaveri Plumbing Services',
    providerType: 'Verified provider org',
    techHref: '/technicians/tech-318',
    warrantyDays: 30,
    lineItems: [
      { label: 'Pressure check and diverter disassembly', amount: '300.00' },
      { label: 'Ceramic cartridge replacement labour', amount: '500.00' },
      { label: '40mm brass-stem cartridge', amount: '580.00' },
    ],
    totalInr: '1380.00',
  },
];

export function HeroDispatchPreview() {
  const [selectedId, setSelectedId] = useState<string>('ac');
  const scenario = SCENARIOS.find((s) => s.id === selectedId) ?? SCENARIOS[0]!;

  return (
    <div className="overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-subtle)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/55 px-5 py-3">
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs font-medium tabular-nums text-[var(--text-primary)]">
            {scenario.requestCode}
          </span>
          <span className="h-3 w-px bg-[var(--border-strong)]" aria-hidden="true" />
          <StatusDot tone="positive">Slot locks on confirm</StatusDot>
        </div>
        <div
          role="group"
          aria-label="Dispatch scenario preview"
          className="inline-flex h-8 items-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5"
        >
          {SCENARIOS.map((item) => {
            const active = selectedId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedId(item.id)}
                className={`inline-flex h-7 items-center rounded-[6px] px-2.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-6">
        <h2 className="text-base font-medium leading-6 text-[var(--text-primary)]">
          {scenario.title}
        </h2>
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
            <MapPin className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
            {scenario.locality}
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
            <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
            {scenario.slot}
          </span>
        </div>

        <div className="mt-5 border-y border-[var(--border-hairline)]">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] py-2.5 text-xs">
            <Link
              href={scenario.techHref}
              className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)] transition-colors hover:text-[var(--accent-primary)]"
            >
              <span>{scenario.providerName}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
            </Link>
            <span className="text-[var(--text-muted)]">{scenario.providerType}</span>
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {scenario.lineItems.map((line) => (
              <div
                key={line.label}
                className="flex items-center justify-between gap-4 py-2.5 text-[13px]"
              >
                <span className="text-[var(--text-secondary)]">{line.label}</span>
                <MoneyDisplay amount={line.amount} size="sm" />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-3 py-3">
            <span className="text-sm font-medium text-[var(--text-primary)]">
              Snapshot quote total
            </span>
            <MoneyDisplay
              amount={scenario.totalInr}
              size="md"
              className="text-[var(--accent-primary)]"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <Shield className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
            <span>
              <span className="font-mono tabular-nums">{scenario.warrantyDays}</span>-day
              workmanship warranty
            </span>
          </span>
          <span className="font-mono text-[11px] text-[var(--text-muted)]">
            Street address masked until booking
          </span>
        </div>
      </div>
    </div>
  );
}
