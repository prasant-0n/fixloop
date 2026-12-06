'use client';

import { useMemo, useState } from 'react';
import { Lock, MapPin } from 'lucide-react';
import {
  Alert,
  Button,
  DataTable,
  Input,
  Label,
  MoneyDisplay,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusDot,
  type DataTableColumn,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { TECHNICIAN_NAV_GROUPS } from '@/lib/workspace-data';

interface MaskedOpportunity {
  id: string;
  code: string;
  category: string;
  title: string;
  locality: string;
  pinCode: string;
  preferredWindowIst: string;
  quotesSubmitted: number;
  symptomNote: string;
}

const OPPORTUNITIES: MaskedOpportunity[] = [
  {
    id: 'req-2044',
    code: 'REQ-2044',
    category: 'Home Appliance Repair',
    title: 'Front-load washing machine drain pump stall',
    locality: 'Indiranagar (address masked)',
    pinCode: '560038',
    preferredWindowIst: 'Today, 16:00 – 19:00 IST',
    quotesSubmitted: 1,
    symptomNote:
      'Unit stalls before spin cycle with standing water and low hum from drain housing.',
  },
  {
    id: 'req-2045',
    code: 'REQ-2045',
    category: 'Home Appliance Repair',
    title: 'RO purifier membrane pressure drop',
    locality: 'HSR Layout (address masked)',
    pinCode: '560102',
    preferredWindowIst: 'Tomorrow, 10:00 – 12:00 IST',
    quotesSubmitted: 0,
    symptomNote: 'TDS meter reads 190 ppm after filter stage; booster pump runs continuously.',
  },
  {
    id: 'req-2046',
    code: 'REQ-2046',
    category: 'Home Electrical',
    title: 'Ceiling fan regulator heat & 3-step hum',
    locality: 'Koramangala (address masked)',
    pinCode: '560034',
    preferredWindowIst: 'Today, 17:30 – 19:00 IST',
    quotesSubmitted: 2,
    symptomNote: 'Modular step regulator smells warm at speed 2; light switch on same gang works.',
  },
];

const COLUMNS: DataTableColumn<MaskedOpportunity>[] = [
  {
    accessorKey: 'code',
    header: 'Lead',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs font-medium tabular-nums">
        {row.original.code}
      </span>
    ),
  },
  {
    accessorKey: 'title',
    header: 'Fault & masked locality',
    cell: ({ row }) => (
      <div>
        <div className="text-[13px] font-medium text-[var(--text-primary)]">
          {row.original.title}
        </div>
        <div className="font-mono text-xs text-[var(--text-muted)]">
          {row.original.locality} · PIN {row.original.pinCode}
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
    accessorKey: 'quotesSubmitted',
    header: 'Quotes',
    cell: ({ row }) => (
      <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
        {row.original.quotesSubmitted} sent
      </span>
    ),
  },
];

export default function TechnicianOpportunitiesPage() {
  const [selectedId, setSelectedId] = useState(OPPORTUNITIES[0]!.id);
  const [activeQuotesCount, setActiveQuotesCount] = useState(2);
  const [visitFee, setVisitFee] = useState('300.00');
  const [labourFee, setLabourFee] = useState('850.00');
  const [partsCap, setPartsCap] = useState('950.00');
  const [warrantyDays, setWarrantyDays] = useState('30');
  const [validHours, setValidHours] = useState('6');
  const [submitting, setSubmitting] = useState(false);

  const selected = OPPORTUNITIES.find((item) => item.id === selectedId) ?? OPPORTUNITIES[0]!;

  const totalInr = useMemo(() => {
    const total = Number(visitFee || 0) + Number(labourFee || 0) + Number(partsCap || 0);
    return Number.isFinite(total) ? total.toFixed(2) : '0.00';
  }, [visitFee, labourFee, partsCap]);

  const submitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeQuotesCount >= 10) return;
    setSubmitting(true);
    await new Promise((resolve) => setTimeout(resolve, 500));
    setSubmitting(false);
    setActiveQuotesCount((prev) => prev + 1);
    toast.success(`Binding quote sent for ${selected.code} (INR ${totalInr})`);
  };

  return (
    <WorkspaceShell
      title="Matched opportunities"
      subtitle="PIN-scoped repair leads with street addresses masked until quote acceptance"
      requiredRoles={['TECHNICIAN']}
      navGroups={TECHNICIAN_NAV_GROUPS}
      headerMeta={
        <StatusDot tone={activeQuotesCount >= 10 ? 'danger' : 'accent'}>
          Active quotes: {activeQuotesCount} / 10
        </StatusDot>
      }
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Alert tone="neutral">
            <div className="flex items-center gap-2 text-xs">
              <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
              <span>
                Customer phone and apartment/street lines are redacted until a customer accepts your
                quotation.
              </span>
            </div>
          </Alert>

          <DataTable
            columns={COLUMNS}
            data={OPPORTUNITIES}
            onRowClick={(row) => setSelectedId(row.id)}
            isRowSelected={(row) => row.id === selected.id}
          />
        </div>

        {/* Sticky Itemized Quote Builder */}
        <aside className="lg:col-span-5">
          <form
            onSubmit={submitQuote}
            className="sticky top-20 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
          >
            <div className="border-b border-[var(--border-hairline)] pb-4">
              <div className="flex items-center justify-between font-mono text-xs text-[var(--text-muted)]">
                <span>Quote builder · {selected.code}</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" strokeWidth={1.5} />
                  PIN {selected.pinCode}
                </span>
              </div>
              <h2 className="mt-1.5 text-sm font-medium text-[var(--text-primary)]">
                {selected.title}
              </h2>
              <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                {selected.symptomNote}
              </p>
            </div>

            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-2 items-center gap-3">
                <Label htmlFor="q-visit">Inspection / visit (INR)</Label>
                <Input
                  id="q-visit"
                  type="number"
                  step="0.01"
                  min="0"
                  value={visitFee}
                  onChange={(e) => setVisitFee(e.target.value)}
                  className="text-right font-mono tabular-nums"
                />
              </div>
              <div className="grid grid-cols-2 items-center gap-3">
                <Label htmlFor="q-labour">Service labour (INR)</Label>
                <Input
                  id="q-labour"
                  type="number"
                  step="0.01"
                  min="0"
                  value={labourFee}
                  onChange={(e) => setLabourFee(e.target.value)}
                  className="text-right font-mono tabular-nums"
                />
              </div>
              <div className="grid grid-cols-2 items-center gap-3">
                <Label htmlFor="q-parts">Parts allowance cap (INR)</Label>
                <Input
                  id="q-parts"
                  type="number"
                  step="0.01"
                  min="0"
                  value={partsCap}
                  onChange={(e) => setPartsCap(e.target.value)}
                  className="text-right font-mono tabular-nums"
                />
              </div>

              <div className="flex items-center justify-between border-y border-[var(--border-hairline)] py-3">
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  Binding quote total
                </span>
                <MoneyDisplay amount={totalInr} size="lg" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Warranty norm</Label>
                  <Select value={warrantyDays} onValueChange={setWarrantyDays}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="15">15 days workmanship</SelectItem>
                      <SelectItem value="30">30 days workmanship</SelectItem>
                      <SelectItem value="45">45 days workmanship</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Quote validity</Label>
                  <Select value={validHours} onValueChange={setValidHours}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="4">4 hours (IST)</SelectItem>
                      <SelectItem value="6">6 hours (IST)</SelectItem>
                      <SelectItem value="12">12 hours (IST)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <Button
              type="submit"
              size="lg"
              className="mt-5 w-full"
              disabled={submitting || activeQuotesCount >= 10}
            >
              {activeQuotesCount >= 10
                ? '10 / 10 active quote limit reached'
                : submitting
                  ? 'Sending binding quote...'
                  : 'Send itemized INR quote'}
            </Button>
          </form>
        </aside>
      </div>
    </WorkspaceShell>
  );
}
