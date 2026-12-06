'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Lock, ShieldCheck, Unlock } from 'lucide-react';
import {
  Button,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@fixloop/ui';

interface PinClusterInfo {
  city: string;
  cluster: string;
  verifiedTechs: number;
  medianQuoteMins: number;
  categories: ReadonlyArray<string>;
}

const PILOT_CLUSTERS: Record<string, PinClusterInfo> = {
  '560034': {
    city: 'Bengaluru',
    cluster: 'Koramangala & HSR North',
    verifiedTechs: 14,
    medianQuoteMins: 14,
    categories: ['ac', 'electrical', 'plumbing', 'appliance'],
  },
  '560038': {
    city: 'Bengaluru',
    cluster: 'Indiranagar & Domlur',
    verifiedTechs: 11,
    medianQuoteMins: 16,
    categories: ['ac', 'electrical', 'plumbing', 'appliance'],
  },
  '560102': {
    city: 'Bengaluru',
    cluster: 'HSR Layout & Bellandur',
    verifiedTechs: 9,
    medianQuoteMins: 18,
    categories: ['ac', 'electrical', 'plumbing', 'appliance'],
  },
  '411001': {
    city: 'Pune',
    cluster: 'Pune Camp & Koregaon Park',
    verifiedTechs: 8,
    medianQuoteMins: 19,
    categories: ['ac', 'electrical', 'plumbing'],
  },
  '500081': {
    city: 'Hyderabad',
    cluster: 'Madhapur & HITEC City',
    verifiedTechs: 10,
    medianQuoteMins: 21,
    categories: ['ac', 'electrical', 'appliance'],
  },
};

const CATEGORY_LABELS: Record<string, string> = {
  ac: 'AC & HVAC Repair',
  electrical: 'Home Electrical',
  plumbing: 'Plumbing',
  appliance: 'Appliance Repair',
};

const LIFECYCLE_STATES = ['REQUESTED', 'QUOTED', 'LOCKED', 'CHECKED_IN', 'COMPLETED'] as const;

export function PinCoverageLedger() {
  const [pin, setPin] = useState('560034');
  const [category, setCategory] = useState('ac');
  const [ledgerMode, setLedgerMode] = useState<'masked' | 'confirmed'>('masked');

  const clusterInfo = useMemo(() => {
    const clean = pin.trim();
    if (!/^\d{6}$/.test(clean)) return null;
    return PILOT_CLUSTERS[clean] ?? null;
  }, [pin]);

  const pinIsValidFormat = /^\d{6}$/.test(pin.trim());
  const categoryCovered = clusterInfo ? clusterInfo.categories.includes(category) : false;

  return (
    <section
      aria-label="Service coverage and address-masking verification"
      className="dark border-y border-[rgba(237,237,237,0.08)] bg-[#141415] text-[#ededed]"
    >
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-16 md:px-8 lg:grid-cols-12 lg:gap-12 lg:py-20">
        {/* Left: Interactive PIN Coverage Checker */}
        <div className="lg:col-span-5">
          <p className="font-mono text-xs text-[#85858b]">Serviceability & slot engine</p>
          <h2 className="mt-3 text-2xl font-medium tracking-[-0.02em] text-[#ededed] md:text-[28px] md:leading-9">
            Check local workshop coverage before signing up
          </h2>
          <p className="mt-3 text-sm leading-6 text-[#a1a1a6]">
            Routing is restricted to verified technicians and provider organizations within your
            6-digit PIN cluster.
          </p>

          <div className="mt-6 space-y-4 rounded-[12px] border border-[rgba(237,237,237,0.08)] bg-[#19191b] p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="coverage-pin" className="text-xs text-[#a1a1a6]">
                  6-digit PIN code
                </Label>
                <Input
                  id="coverage-pin"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="560034"
                  className="border-[rgba(237,237,237,0.14)] bg-[#232325] font-mono tabular-nums text-[#ededed] placeholder:text-[#85858b]"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="coverage-category" className="text-xs text-[#a1a1a6]">
                  Trade category
                </Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger
                    id="coverage-category"
                    className="border-[rgba(237,237,237,0.14)] bg-[#232325] text-[#ededed]"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="border-[rgba(237,237,237,0.14)] bg-[#19191b] text-[#ededed]">
                    {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                      <SelectItem key={key} value={key} className="focus:bg-[#232325]">
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="border-t border-[rgba(237,237,237,0.08)] pt-4">
              {!pinIsValidFormat ? (
                <p className="font-mono text-xs text-[#85858b]">
                  Enter a 6-digit Indian PIN code (try 560034, 560038, 411001, or 500081).
                </p>
              ) : clusterInfo && categoryCovered ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 font-medium text-[#4cc38a]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#4cc38a]" />
                      Active cluster · {clusterInfo.city}
                    </span>
                    <span className="font-mono tabular-nums text-[#a1a1a6]">
                      {clusterInfo.cluster}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 divide-x divide-[rgba(237,237,237,0.08)] rounded-[8px] border border-[rgba(237,237,237,0.08)] bg-[#141415]">
                    <div className="px-3 py-2.5">
                      <p className="text-[11px] text-[#85858b]">Verified workshops</p>
                      <p className="mt-0.5 font-mono text-sm font-medium tabular-nums text-[#ededed]">
                        {clusterInfo.verifiedTechs} active
                      </p>
                    </div>
                    <div className="px-3 py-2.5">
                      <p className="text-[11px] text-[#85858b]">Median first quote</p>
                      <p className="mt-0.5 font-mono text-sm font-medium tabular-nums text-[#ededed]">
                        {clusterInfo.medianQuoteMins} min (IST)
                      </p>
                    </div>
                  </div>
                  <Button
                    asChild
                    size="sm"
                    className="w-full bg-[#14b8a6] text-[#09090b] hover:bg-[#0d9488]"
                  >
                    <Link href={`/customer/requests/new?pin=${pin}&category=${category}`}>
                      Start request for {pin}
                      <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                    </Link>
                  </Button>
                </div>
              ) : (
                <p className="text-xs leading-5 text-[#f59e0b]">
                  {clusterInfo
                    ? `${CATEGORY_LABELS[category]} is not active in ${clusterInfo.city} (${pin}) yet.`
                    : `PIN ${pin} is outside active pilot clusters. Current pilot coverage: 560034, 560038, 560102, 411001, 500081.`}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Right: Coded Address Masking & Slot Lock Inspector */}
        <div className="lg:col-span-7">
          <div className="overflow-hidden rounded-[12px] border border-[rgba(237,237,237,0.1)] bg-[#19191b]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(237,237,237,0.08)] px-5 py-3.5">
              <div className="flex items-center gap-2 font-mono text-xs text-[#a1a1a6]">
                <ShieldCheck className="h-4 w-4 text-[#14b8a6]" strokeWidth={1.5} />
                <span>Auditable state & privacy transition</span>
              </div>
              <div className="inline-flex rounded-[8px] border border-[rgba(237,237,237,0.08)] bg-[#141415] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setLedgerMode('masked')}
                  className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1 transition-colors ${
                    ledgerMode === 'masked'
                      ? 'bg-[#232325] font-medium text-[#ededed]'
                      : 'text-[#85858b] hover:text-[#ededed]'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Pre-booking (Masked)
                </button>
                <button
                  type="button"
                  onClick={() => setLedgerMode('confirmed')}
                  className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1 transition-colors ${
                    ledgerMode === 'confirmed'
                      ? 'bg-[#232325] font-medium text-[#ededed]'
                      : 'text-[#85858b] hover:text-[#ededed]'
                  }`}
                >
                  <Unlock className="h-3.5 w-3.5 text-[#4cc38a]" strokeWidth={1.5} />
                  Confirmed (Locked)
                </button>
              </div>
            </div>

            <div className="divide-y divide-[rgba(237,237,237,0.08)] px-5 font-mono text-xs">
              <div className="grid grid-cols-12 gap-3 py-3">
                <span className="col-span-4 text-[#85858b]">streetAddress</span>
                <span className="col-span-8 text-[#ededed]">
                  {ledgerMode === 'masked' ? (
                    <span className="text-[#f59e0b]">
                      &quot;[redacted until booking confirmation]&quot;
                    </span>
                  ) : (
                    <span>&quot;Flat 402, 4th Block Koramangala, Bengaluru 560034&quot;</span>
                  )}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-3 py-3">
                <span className="col-span-4 text-[#85858b]">customerPhone</span>
                <span className="col-span-8 text-[#ededed]">
                  {ledgerMode === 'masked' ? (
                    <span className="text-[#85858b]">&quot;hidden during quoting&quot;</span>
                  ) : (
                    <span>&quot;+91 98••••4312 (relay active for slot window)&quot;</span>
                  )}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-3 py-3">
                <span className="col-span-4 text-[#85858b]">slotExclusionLock</span>
                <span className="col-span-8">
                  {ledgerMode === 'masked' ? (
                    <span className="text-[#85858b]">
                      none — concurrent quotes open until acceptance
                    </span>
                  ) : (
                    <span className="text-[#4cc38a]">
                      btree_gist [2026-12-05 14:30+05:30, 16:00+05:30) · tech-318
                    </span>
                  )}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-3 py-3">
                <span className="col-span-4 text-[#85858b]">quoteSnapshot</span>
                <span className="col-span-8 tabular-nums text-[#ededed]">
                  INR 1,150.00 (inspection 350.00 · labour 650.00 · parts cap 150.00)
                </span>
              </div>
            </div>

            <div className="border-t border-[rgba(237,237,237,0.08)] bg-[#141415] px-5 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {LIFECYCLE_STATES.map((state, idx) => {
                  const active = ledgerMode === 'masked' ? idx <= 1 : idx <= 2;
                  return (
                    <div key={state} className="flex items-center gap-2 font-mono text-[11px]">
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded-full ${
                          active
                            ? 'bg-[#14b8a6] text-[#09090b]'
                            : 'border border-[rgba(237,237,237,0.16)] text-[#85858b]'
                        }`}
                      >
                        {active ? <Check className="h-2.5 w-2.5" strokeWidth={2.5} /> : idx + 1}
                      </span>
                      <span className={active ? 'text-[#ededed]' : 'text-[#85858b]'}>{state}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
