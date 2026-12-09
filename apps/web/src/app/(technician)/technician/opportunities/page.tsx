'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  DeclineReasonCode,
  QuotationDto,
  QuotationItemType,
  TechnicianOpportunityDto,
} from '@fixloop/contracts';
import { Download, FilePlus2, Inbox, Lock, MapPin, Plus, Trash2 } from 'lucide-react';
import {
  Alert,
  Button,
  DataTable,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  Label,
  MoneyDisplay,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SkeletonSplitPane,
  StatusDot,
  Textarea,
  type DataTableColumn,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest, downloadProtectedFile } from '@/lib/api-client';
import { TECHNICIAN_NAV_GROUPS } from '@/lib/workspace-data';

interface QuoteDraftRow {
  itemType: QuotationItemType;
  description: string;
  quantity: string;
  unitPriceInr: string;
}

interface ChangeOrderRow {
  itemType: 'LABOUR' | 'PART';
  description: string;
  quantity: string;
  unitPriceInr: string;
}

function toPaise(raw: string): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100);
}

function computeQuotePreviewTotal(
  items: ReadonlyArray<QuoteDraftRow>,
  discountInr: string,
  taxInr: string,
): string {
  let subtotalPaise = 0;
  for (const row of items) {
    const qtyHundredths = toPaise(row.quantity);
    const pricePaise = toPaise(row.unitPriceInr);
    subtotalPaise += Math.round((qtyHundredths * pricePaise) / 100);
  }
  const netPaise = Math.max(0, subtotalPaise - toPaise(discountInr)) + toPaise(taxInr);
  return (netPaise / 100).toFixed(2);
}

const COLUMNS: DataTableColumn<TechnicianOpportunityDto>[] = [
  {
    accessorKey: 'requestCode',
    header: 'Lead',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs font-medium tabular-nums">
        {row.original.requestCode}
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
          {row.original.maskedLocality}
        </div>
      </div>
    ),
  },
  {
    accessorKey: 'preferredDateIst',
    header: 'IST window',
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-secondary)]">
        {row.original.preferredDateIst} {row.original.preferredStartLocal}–
        {row.original.preferredEndLocal}
      </span>
    ),
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => (
      <StatusDot
        tone={
          row.original.status === 'OFFERED'
            ? 'accent'
            : row.original.status === 'DECLINED'
              ? 'danger'
              : 'positive'
        }
      >
        {row.original.status}
      </StatusDot>
    ),
  },
];

export default function TechnicianOpportunitiesPage() {
  const [opportunities, setOpportunities] = useState<TechnicianOpportunityDto[]>([]);
  const [myQuotations, setMyQuotations] = useState<QuotationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [declineOpen, setDeclineOpen] = useState(false);
  const [reasonCode, setReasonCode] = useState<DeclineReasonCode>('OPPORTUNITY_DECLINED_CAPACITY');
  const [declineNotes, setDeclineNotes] = useState('');
  const [declining, setDeclining] = useState(false);

  const [quoteOpen, setQuoteOpen] = useState(false);
  const [parentQuoteId, setParentQuoteId] = useState<string | undefined>(undefined);
  const [quoteItems, setQuoteItems] = useState<QuoteDraftRow[]>([
    {
      itemType: 'VISIT_FEE',
      description: 'Inspection & diagnostic check',
      quantity: '1.00',
      unitPriceInr: '199.00',
    },
    {
      itemType: 'LABOUR',
      description: 'Repair workmanship',
      quantity: '1.00',
      unitPriceInr: '450.00',
    },
  ]);
  const [discountInr, setDiscountInr] = useState('0.00');
  const [taxInr, setTaxInr] = useState('0.00');
  const [warrantyDays, setWarrantyDays] = useState('30');
  const [scopeNotes, setScopeNotes] = useState('');
  const [submittingQuote, setSubmittingQuote] = useState(false);

  const [coOpen, setCoOpen] = useState(false);
  const [coTitle, setCoTitle] = useState('');
  const [coJustification, setCoJustification] = useState('');
  const [coItems, setCoItems] = useState<ChangeOrderRow[]>([
    {
      itemType: 'PART',
      description: 'Replacement condenser capacitor',
      quantity: '1.00',
      unitPriceInr: '420.00',
    },
  ]);
  const [coTaxInr, setCoTaxInr] = useState('0.00');
  const [submittingCo, setSubmittingCo] = useState(false);

  const loadOpportunities = useCallback(async () => {
    setLoading(true);
    try {
      await apiRequest('/technicians/me');
      const [oppData, quoteData] = await Promise.all([
        apiRequest<{ opportunities: TechnicianOpportunityDto[] }>('/technicians/me/opportunities'),
        apiRequest<{ quotations: QuotationDto[] }>('/technicians/me/quotations'),
      ]);
      setOpportunities(oppData.opportunities);
      setMyQuotations(quoteData.quotations);
      if (oppData.opportunities.length > 0) {
        setSelectedId((prev) =>
          prev && oppData.opportunities.some((o) => o.candidateId === prev)
            ? prev
            : oppData.opportunities[0]!.candidateId,
        );
      } else {
        setSelectedId(null);
      }
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to load opportunities');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOpportunities();
  }, [loadOpportunities]);

  const selected =
    opportunities.find((item) => item.candidateId === selectedId) ?? opportunities[0] ?? null;

  const relatedQuotes = selected
    ? myQuotations.filter((q) => q.repairRequestId === selected.repairRequestId)
    : [];
  const latestQuote = relatedQuotes[0] ?? null;

  const activeCount = opportunities.filter(
    (o) => o.status === 'OFFERED' || o.status === 'QUOTED',
  ).length;

  const openQuoteModal = (revisionOf?: QuotationDto) => {
    if (revisionOf) {
      setParentQuoteId(revisionOf.id);
      setQuoteItems(
        revisionOf.items.map((item) => ({
          itemType: item.itemType,
          description: item.description,
          quantity: item.quantity,
          unitPriceInr: item.unitPriceInr,
        })),
      );
      setDiscountInr(revisionOf.discountInr);
      setTaxInr(revisionOf.taxInr);
      setWarrantyDays(String(revisionOf.warrantyDays));
      setScopeNotes(revisionOf.scopeNotes);
    } else {
      setParentQuoteId(undefined);
      setScopeNotes('');
    }
    setQuoteOpen(true);
  };

  const submitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSubmittingQuote(true);
    try {
      const created = await apiRequest<QuotationDto>(
        `/repair-requests/${selected.repairRequestId}/quotes`,
        {
          method: 'POST',
          body: JSON.stringify({
            ...(parentQuoteId ? { parentQuotationId: parentQuoteId } : {}),
            items: quoteItems,
            discountInr,
            taxInr,
            warrantyDays: Number(warrantyDays) || 30,
            scopeNotes: scopeNotes.trim(),
            submitImmediately: true,
          }),
        },
      );
      toast.success(`Quotation ${created.code} v${created.version} submitted`);
      setQuoteOpen(false);
      await loadOpportunities();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to submit quotation');
    } finally {
      setSubmittingQuote(false);
    }
  };

  const submitChangeOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!latestQuote || latestQuote.status !== 'ACCEPTED') return;
    setSubmittingCo(true);
    try {
      await apiRequest(`/quotations/${latestQuote.id}/change-orders`, {
        method: 'POST',
        body: JSON.stringify({
          title: coTitle.trim(),
          justification: coJustification.trim(),
          items: coItems,
          taxInr: coTaxInr,
        }),
      });
      toast.success('Change order proposed — waiting for customer approval');
      setCoOpen(false);
      setCoTitle('');
      setCoJustification('');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to propose change order');
    } finally {
      setSubmittingCo(false);
    }
  };

  const submitDecline = async () => {
    if (!selected) return;
    setDeclining(true);
    try {
      await apiRequest(`/technicians/me/opportunities/${selected.candidateId}/decline`, {
        method: 'POST',
        body: JSON.stringify({
          reasonCode,
          notes: declineNotes.trim() || undefined,
        }),
      });
      toast.success(`Opportunity ${selected.requestCode} declined`);
      setDeclineOpen(false);
      setDeclineNotes('');
      await loadOpportunities();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to decline opportunity');
    } finally {
      setDeclining(false);
    }
  };

  return (
    <WorkspaceShell
      title="Matched opportunities"
      subtitle="PIN-scoped repair leads with street addresses masked until quote acceptance"
      requiredRoles={['TECHNICIAN']}
      navGroups={TECHNICIAN_NAV_GROUPS}
      headerMeta={
        <StatusDot tone={activeCount >= 10 ? 'danger' : 'accent'}>
          Active leads: {activeCount} / 10
        </StatusDot>
      }
    >
      {loading ? (
        <SkeletonSplitPane />
      ) : !selected ? (
        <EmptyState
          icon={Inbox}
          title="No matched opportunities right now"
          description="Approved KYC status, active trade skills, matching PIN coverage, and open IST slots are required to receive customer leads."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <Alert tone="neutral">
              <div className="flex items-center gap-2 text-xs">
                <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
                <span>
                  Customer phone and residential street lines remain redacted until a customer
                  confirms your quotation.
                </span>
              </div>
            </Alert>

            <DataTable
              columns={COLUMNS}
              data={opportunities}
              onRowClick={(row) => setSelectedId(row.candidateId)}
              isRowSelected={(row) => row.candidateId === selected.candidateId}
            />
          </div>

          <aside className="lg:col-span-5">
            <div className="sticky top-20 space-y-5 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <div className="border-b border-[var(--border-hairline)] pb-4">
                <div className="flex items-center justify-between font-mono text-xs text-[var(--text-muted)]">
                  <span>{selected.requestCode}</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" strokeWidth={1.5} />
                    PIN {selected.pincode}
                  </span>
                </div>
                <h2 className="mt-1.5 text-sm font-medium text-[var(--text-primary)]">
                  {selected.title}
                </h2>
                <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                  {selected.description}
                </p>
              </div>

              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[var(--text-muted)]">Locality</dt>
                  <dd className="text-[var(--text-primary)]">{selected.maskedLocality}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-muted)]">Preferred IST window</dt>
                  <dd className="font-mono tabular-nums text-[var(--text-primary)]">
                    {selected.preferredDateIst} {selected.preferredStartLocal}–
                    {selected.preferredEndLocal}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-muted)]">Service</dt>
                  <dd className="text-[var(--text-primary)]">{selected.serviceName}</dd>
                </div>
              </dl>

              {latestQuote && (
                <div className="space-y-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-medium text-[var(--text-primary)]">
                      {latestQuote.code} · v{latestQuote.version}
                    </span>
                    <StatusDot
                      tone={
                        latestQuote.status === 'ACCEPTED'
                          ? 'positive'
                          : latestQuote.status === 'SUPERSEDED' || latestQuote.status === 'EXPIRED'
                            ? 'warning'
                            : 'accent'
                      }
                    >
                      {latestQuote.status}
                    </StatusDot>
                  </div>
                  <div className="flex items-center justify-between text-[var(--text-secondary)]">
                    <span>Quoted total</span>
                    <MoneyDisplay amount={latestQuote.totalInr} size="sm" />
                  </div>
                  {latestQuote.revisionNote && (
                    <p className="border-t border-[var(--border-hairline)] pt-2 text-[var(--text-secondary)]">
                      Revision note: {latestQuote.revisionNote}
                    </p>
                  )}
                </div>
              )}

              {selected.attachments.length > 0 && (
                <div className="border-t border-[var(--border-hairline)] pt-4">
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    Diagnostic photos ({selected.attachments.length})
                  </p>
                  <div className="mt-2 space-y-1.5">
                    {selected.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between rounded-[6px] border border-[var(--border-hairline)] px-3 py-2 text-xs"
                      >
                        <span className="truncate font-mono text-[var(--text-secondary)]">
                          {att.originalFilename}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Download ${att.originalFilename}`}
                          onClick={() =>
                            void downloadProtectedFile(
                              att.downloadPath,
                              att.originalFilename,
                            ).catch(() => toast.error('Unable to download photo'))
                          }
                        >
                          <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(selected.status === 'OFFERED' || selected.status === 'QUOTED') && (
                <div className="flex flex-wrap justify-between gap-2 border-t border-[var(--border-hairline)] pt-4">
                  {selected.status === 'OFFERED' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDeclineOpen(true)}
                    >
                      Decline lead
                    </Button>
                  )}
                  {latestQuote?.status === 'ACCEPTED' ? (
                    <Button
                      type="button"
                      size="sm"
                      className="ml-auto"
                      onClick={() => setCoOpen(true)}
                    >
                      <FilePlus2 className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.5} />
                      Propose change order
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      className="ml-auto"
                      onClick={() => openQuoteModal(latestQuote ?? undefined)}
                    >
                      {latestQuote
                        ? `Submit revision v${latestQuote.version + 1}`
                        : 'Build INR quote'}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      <Dialog open={quoteOpen} onOpenChange={setQuoteOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {parentQuoteId ? 'Submit quotation revision' : 'Build itemized INR quotation'} ·{' '}
              {selected?.requestCode}
            </DialogTitle>
            <DialogDescription>
              Totals are authoritatively recalculated server-side using decimal arithmetic.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void submitQuote(e)} className="mt-4 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Itemized line items</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setQuoteItems((prev) => [
                      ...prev,
                      { itemType: 'PART', description: '', quantity: '1.00', unitPriceInr: '0.00' },
                    ])
                  }
                >
                  <Plus className="mr-1 h-3.5 w-3.5" strokeWidth={1.5} />
                  Add line
                </Button>
              </div>
              <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                {quoteItems.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-12 items-center gap-2">
                    <div className="col-span-3">
                      <Select
                        value={row.itemType}
                        onValueChange={(v) =>
                          setQuoteItems((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, itemType: v as QuotationItemType } : item,
                            ),
                          )
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="VISIT_FEE">VISIT_FEE</SelectItem>
                          <SelectItem value="LABOUR">LABOUR</SelectItem>
                          <SelectItem value="PART">PART</SelectItem>
                          <SelectItem value="DIAGNOSTIC">DIAGNOSTIC</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-5">
                      <Input
                        value={row.description}
                        onChange={(e) =>
                          setQuoteItems((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, description: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Line description"
                        required
                      />
                    </div>
                    <div className="col-span-1">
                      <Input
                        value={row.quantity}
                        onChange={(e) =>
                          setQuoteItems((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, quantity: e.target.value } : item,
                            ),
                          )
                        }
                        className="font-mono tabular-nums"
                        required
                      />
                    </div>
                    <div className="col-span-2">
                      <Input
                        value={row.unitPriceInr}
                        onChange={(e) =>
                          setQuoteItems((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, unitPriceInr: e.target.value } : item,
                            ),
                          )
                        }
                        className="font-mono tabular-nums"
                        required
                      />
                    </div>
                    <div className="col-span-1 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={quoteItems.length <= 1}
                        onClick={() =>
                          setQuoteItems((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="q-discount">Discount INR</Label>
                <Input
                  id="q-discount"
                  value={discountInr}
                  onChange={(e) => setDiscountInr(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="q-tax">GST / Tax INR</Label>
                <Input
                  id="q-tax"
                  value={taxInr}
                  onChange={(e) => setTaxInr(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="q-warranty">Warranty (days)</Label>
                <Input
                  id="q-warranty"
                  type="number"
                  min={0}
                  max={365}
                  value={warrantyDays}
                  onChange={(e) => setWarrantyDays(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="q-scope">Scope & workmanship notes</Label>
              <Textarea
                id="q-scope"
                value={scopeNotes}
                onChange={(e) => setScopeNotes(e.target.value)}
                placeholder="Describe included work, spare specs, and post-repair test steps..."
                required
              />
            </div>

            <div className="flex items-center justify-between rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3 text-xs">
              <span className="text-[var(--text-secondary)]">Estimated net quotation</span>
              <MoneyDisplay
                amount={computeQuotePreviewTotal(quoteItems, discountInr, taxInr)}
                size="sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={submittingQuote}
                onClick={() => setQuoteOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submittingQuote || scopeNotes.trim().length < 8}>
                {submittingQuote ? 'Submitting quotation...' : 'Submit quotation'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={coOpen} onOpenChange={setCoOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Propose change order · {latestQuote?.code}</DialogTitle>
            <DialogDescription>
              Extra chargeable work requires explicit customer approval before billing.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void submitChangeOrder(e)} className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="co-title">Change order title</Label>
              <Input
                id="co-title"
                value={coTitle}
                onChange={(e) => setCoTitle(e.target.value)}
                placeholder="e.g., Replace 35 MFD outdoor run capacitor"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="co-justification">Technical justification</Label>
              <Textarea
                id="co-justification"
                value={coJustification}
                onChange={(e) => setCoJustification(e.target.value)}
                placeholder="Diagnostic measurement and failure evidence..."
                required
              />
            </div>
            <div className="grid grid-cols-12 gap-2">
              <div className="col-span-6">
                <Label>Extra item description</Label>
                <Input
                  value={coItems[0]?.description ?? ''}
                  onChange={(e) =>
                    setCoItems((prev) => [{ ...prev[0]!, description: e.target.value }])
                  }
                  required
                />
              </div>
              <div className="col-span-3">
                <Label>Type</Label>
                <Select
                  value={coItems[0]?.itemType ?? 'PART'}
                  onValueChange={(v) =>
                    setCoItems((prev) => [{ ...prev[0]!, itemType: v as 'LABOUR' | 'PART' }])
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PART">PART</SelectItem>
                    <SelectItem value="LABOUR">LABOUR</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-3">
                <Label>Amount INR</Label>
                <Input
                  value={coItems[0]?.unitPriceInr ?? '0.00'}
                  onChange={(e) =>
                    setCoItems((prev) => [{ ...prev[0]!, unitPriceInr: e.target.value }])
                  }
                  className="font-mono tabular-nums"
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="co-tax">Additional tax INR</Label>
              <Input
                id="co-tax"
                value={coTaxInr}
                onChange={(e) => setCoTaxInr(e.target.value)}
                className="font-mono tabular-nums"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={submittingCo}
                onClick={() => setCoOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  submittingCo || coTitle.trim().length < 5 || coJustification.trim().length < 10
                }
              >
                {submittingCo ? 'Sending proposal...' : 'Propose change order'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={declineOpen} onOpenChange={setDeclineOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Decline opportunity {selected?.requestCode}</DialogTitle>
            <DialogDescription>
              Select a structured reason code to free capacity for alternate technicians.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label>Structured reason</Label>
              <Select
                value={reasonCode}
                onValueChange={(v) => setReasonCode(v as DeclineReasonCode)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="OPPORTUNITY_DECLINED_CAPACITY">
                    OPPORTUNITY_DECLINED_CAPACITY
                  </SelectItem>
                  <SelectItem value="OPPORTUNITY_DECLINED_DISTANCE">
                    OPPORTUNITY_DECLINED_DISTANCE
                  </SelectItem>
                  <SelectItem value="OPPORTUNITY_DECLINED_SCOPE">
                    OPPORTUNITY_DECLINED_SCOPE
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="decline-notes">Note (optional)</Label>
              <Textarea
                id="decline-notes"
                value={declineNotes}
                onChange={(e) => setDeclineNotes(e.target.value)}
                placeholder="Optional note for ops analytics..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={declining}
                onClick={() => setDeclineOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={declining}
                onClick={() => void submitDecline()}
              >
                {declining ? 'Declining...' : 'Confirm decline'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </WorkspaceShell>
  );
}
