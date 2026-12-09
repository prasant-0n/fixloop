'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type {
  OrganizationDto,
  ProviderPricingType,
  ProviderServiceOfferingDto,
  ServiceDto,
} from '@fixloop/contracts';
import { Wrench } from 'lucide-react';
import {
  Button,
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
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { PROVIDER_NAV_GROUPS } from '@/lib/workspace-data';

export default function ProviderServicesPage() {
  const [org, setOrg] = useState<OrganizationDto | null>(null);
  const [catalogServices, setCatalogServices] = useState<ServiceDto[]>([]);
  const [offerings, setOfferings] = useState<ProviderServiceOfferingDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [pricingType, setPricingType] = useState<ProviderPricingType>('FIXED');
  const [visitFeeInr, setVisitFeeInr] = useState('350.00');
  const [basePriceInr, setBasePriceInr] = useState('799.00');
  const [savingOffering, setSavingOffering] = useState(false);

  const [pinsInput, setPinsInput] = useState('');
  const [savingPins, setSavingPins] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [orgsRes, srvRes] = await Promise.all([
        apiRequest<{ organizations: OrganizationDto[] }>('/organizations/mine'),
        apiRequest<{ services: ServiceDto[] }>('/services'),
      ]);
      const primary = orgsRes.organizations[0] ?? null;
      setOrg(primary);
      setCatalogServices(srvRes.services);
      if (srvRes.services.length > 0 && !selectedServiceId) {
        const first = srvRes.services[0]!;
        setSelectedServiceId(first.id);
        setVisitFeeInr(first.defaultVisitFee);
        setBasePriceInr(first.minEstimateInr);
      }

      if (primary) {
        setPinsInput(primary.servicePincodes.join(', '));
        const offRes = await apiRequest<{ offerings: ProviderServiceOfferingDto[] }>(
          `/organizations/${primary.id}/services`,
        );
        setOfferings(offRes.offerings);
      }
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to load offerings');
    } finally {
      setLoading(false);
    }
  }, [selectedServiceId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const saveOffering = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!org || !selectedServiceId) return;
    setSavingOffering(true);
    try {
      await apiRequest<ProviderServiceOfferingDto>(`/organizations/${org.id}/services`, {
        method: 'PUT',
        body: JSON.stringify({
          serviceId: selectedServiceId,
          pricingType,
          visitFeeInr,
          basePriceInr: pricingType === 'FIXED' ? basePriceInr : null,
          warrantyDays: 30,
          isActive: true,
        }),
      });
      await loadData();
      toast.success('Organization service offering saved with decimal validation');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to save offering');
    } finally {
      setSavingOffering(false);
    }
  };

  const savePins = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!org) return;
    const parsed = pinsInput
      .split(',')
      .map((p) => p.trim())
      .filter((p) => p.length > 0);
    setSavingPins(true);
    try {
      const updated = await apiRequest<OrganizationDto>(`/organizations/${org.id}/service-areas`, {
        method: 'PUT',
        body: JSON.stringify({ pincodes: parsed, city: org.primaryCity }),
      });
      setOrg(updated);
      setPinsInput(updated.servicePincodes.join(', '));
      toast.success('Organization PIN cluster list updated');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update PIN clusters');
    } finally {
      setSavingPins(false);
    }
  };

  return (
    <WorkspaceShell
      title="Service offerings & coverage"
      subtitle="Organization trade offerings, INR decimal pricing rules, and serviceable PIN clusters"
      requiredRoles={['PROVIDER_MANAGER']}
      navGroups={PROVIDER_NAV_GROUPS}
    >
      {loading ? (
        <SkeletonSplitPane />
      ) : !org ? (
        <EmptyState
          icon={Wrench}
          title="No provider organization found"
          description="Register your organization in Business KYC before configuring trade offerings and PIN areas."
          action={
            <Button asChild size="sm">
              <Link href="/provider/onboarding">Setup organization</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="space-y-5 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-7">
            <div>
              <h2 className="text-sm font-medium text-[var(--text-primary)]">
                Configure service offering
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Validated server-side against catalog pricing bounds for {org.code}.
              </p>
            </div>

            <form onSubmit={(e) => void saveOffering(e)} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Catalog service</Label>
                  <Select
                    value={selectedServiceId}
                    onValueChange={(value) => {
                      setSelectedServiceId(value);
                      const existingOffering = offerings.find((off) => off.serviceId === value);
                      if (existingOffering) {
                        setPricingType(existingOffering.pricingType);
                        setVisitFeeInr(existingOffering.visitFeeInr);
                        if (existingOffering.basePriceInr) {
                          setBasePriceInr(existingOffering.basePriceInr);
                        }
                        return;
                      }
                      const svc = catalogServices.find((s) => s.id === value);
                      if (svc) {
                        setVisitFeeInr(svc.defaultVisitFee);
                        setBasePriceInr(svc.minEstimateInr);
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Choose service" />
                    </SelectTrigger>
                    <SelectContent>
                      {catalogServices.map((srv) => (
                        <SelectItem key={srv.id} value={srv.id}>
                          {srv.code} · {srv.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Pricing model</Label>
                  <Select
                    value={pricingType}
                    onValueChange={(v) => setPricingType(v as ProviderPricingType)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="FIXED">FIXED (Upfront INR)</SelectItem>
                      <SelectItem value="QUOTED">QUOTED (Inspection + Quote)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="visit-fee">Visit inspection fee (INR)</Label>
                  <Input
                    id="visit-fee"
                    value={visitFeeInr}
                    onChange={(e) => setVisitFeeInr(e.target.value)}
                    className="font-mono tabular-nums"
                    required
                  />
                </div>
                {pricingType === 'FIXED' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="base-price">Fixed base price (INR)</Label>
                    <Input
                      id="base-price"
                      value={basePriceInr}
                      onChange={(e) => setBasePriceInr(e.target.value)}
                      className="font-mono tabular-nums"
                      required
                    />
                  </div>
                )}
              </div>

              <Button type="submit" size="sm" disabled={savingOffering}>
                {savingOffering ? 'Saving offering...' : 'Save service offering'}
              </Button>
            </form>

            <div className="border-t border-[var(--border-hairline)] pt-4">
              <h3 className="text-xs font-medium text-[var(--text-primary)]">
                Active offerings ({offerings.length})
              </h3>
              <div className="mt-2 divide-y divide-[var(--border-hairline)]">
                {offerings.length === 0 ? (
                  <p className="py-3 text-xs text-[var(--text-muted)]">
                    No offerings configured yet.
                  </p>
                ) : (
                  offerings.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-4 py-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-[var(--text-muted)]">
                            {item.serviceCode}
                          </span>
                          <span className="text-[13px] font-medium text-[var(--text-primary)]">
                            {item.serviceName}
                          </span>
                          <StatusDot tone={item.isActive ? 'positive' : 'neutral'}>
                            {item.pricingType}
                          </StatusDot>
                        </div>
                      </div>
                      <div className="flex items-center gap-4 text-xs">
                        <span className="text-[var(--text-muted)]">
                          Visit <MoneyDisplay amount={item.visitFeeInr} size="sm" />
                        </span>
                        {item.basePriceInr && (
                          <span className="text-[var(--text-primary)]">
                            Base <MoneyDisplay amount={item.basePriceInr} size="sm" />
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          <section className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-5">
            <h2 className="text-sm font-medium text-[var(--text-primary)]">
              Organization PIN cluster list
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Comma-separated 6-digit Indian PIN codes served by {org.legalName}.
            </p>
            <form onSubmit={(e) => void savePins(e)} className="mt-4 space-y-3">
              <Input
                value={pinsInput}
                onChange={(e) => setPinsInput(e.target.value)}
                placeholder="560034, 560038, 560102"
                className="font-mono text-xs tabular-nums"
                required
              />
              <Button type="submit" size="sm" disabled={savingPins}>
                {savingPins ? 'Updating PINs...' : 'Save organization coverage'}
              </Button>
            </form>
          </section>
        </div>
      )}
    </WorkspaceShell>
  );
}
