'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type {
  PinCoverageSummaryDto,
  RepairRequestDto,
  ServiceDto,
  UserAddressDto,
} from '@fixloop/contracts';
import { AlertCircle, CheckCircle2, ImagePlus, MapPin, Shield, X } from 'lucide-react';
import {
  Alert,
  Button,
  Calendar,
  Checkbox,
  Input,
  Label,
  MoneyDisplay,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  StatusDot,
  Stepper,
  Textarea,
  type StepItem,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { CUSTOMER_NAV_GROUPS } from '@/lib/workspace-data';

const IST_WINDOWS = [
  { label: '10:00 – 12:00 IST', start: '10:00', end: '12:00' },
  { label: '12:00 – 14:00 IST', start: '12:00', end: '14:00' },
  { label: '14:30 – 16:30 IST', start: '14:30', end: '16:30' },
  { label: '17:00 – 19:00 IST', start: '17:00', end: '19:00' },
] as const;

function toIstDateString(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function WizardInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialPin = searchParams.get('pin') ?? '560034';
  const initialCat = searchParams.get('category') ?? '';

  const [loadingInit, setLoadingInit] = useState(true);
  const [services, setServices] = useState<ServiceDto[]>([]);
  const [savedAddresses, setSavedAddresses] = useState<UserAddressDto[]>([]);

  const [stepIndex, setStepIndex] = useState(0);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);

  const [addressMode, setAddressMode] = useState<'saved' | 'custom'>('saved');
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [customLabel, setCustomLabel] = useState('Residence');
  const [customStreet, setCustomStreet] = useState('');
  const [customCity, setCustomCity] = useState('Bengaluru');
  const [customPin, setCustomPin] = useState(initialPin);

  const [coverage, setCoverage] = useState<PinCoverageSummaryDto | null>(null);
  const [preferredDate, setPreferredDate] = useState<Date | undefined>(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow;
  });
  const [windowLabel, setWindowLabel] = useState<string>(IST_WINDOWS[2].label);
  const [nonEmergencyAck, setNonEmergencyAck] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadBootstrap = useCallback(async () => {
    setLoadingInit(true);
    try {
      const [srvData, addrData] = await Promise.all([
        apiRequest<{ services: ServiceDto[] }>('/services'),
        apiRequest<{ addresses: UserAddressDto[] }>('/customer/addresses'),
      ]);
      setServices(srvData.services);
      const matched = initialCat
        ? srvData.services.find((s) => s.categorySlug === initialCat)
        : undefined;
      setSelectedServiceId(matched?.id ?? srvData.services[0]?.id ?? '');

      setSavedAddresses(addrData.addresses);
      if (addrData.addresses.length > 0) {
        setSelectedAddressId(addrData.addresses[0]!.id);
        setAddressMode('saved');
      } else {
        setAddressMode('custom');
      }
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to load intake catalog');
    } finally {
      setLoadingInit(false);
    }
  }, [initialCat]);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  const selectedAddress = savedAddresses.find((addr) => addr.id === selectedAddressId) ?? null;
  const activePin =
    addressMode === 'saved' && selectedAddress ? selectedAddress.pincode : customPin.trim();
  const pinValidFormat = /^[1-9]\d{5}$/.test(activePin);

  useEffect(() => {
    if (!pinValidFormat) {
      setCoverage(null);
      return;
    }
    let active = true;
    void apiRequest<PinCoverageSummaryDto>(`/coverage/${activePin}`)
      .then((res) => {
        if (active) setCoverage(res);
      })
      .catch(() => {
        if (active) setCoverage(null);
      });
    return () => {
      active = false;
    };
  }, [activePin, pinValidFormat]);

  const selectedService = services.find((s) => s.id === selectedServiceId) ?? services[0] ?? null;
  const selectedWindow = IST_WINDOWS.find((w) => w.label === windowLabel) ?? IST_WINDOWS[2];

  const steps: StepItem[] = useMemo(
    () => [
      {
        id: 'cat',
        title: 'Service',
        detail: selectedService?.name ?? 'Select service',
        status: stepIndex > 0 ? 'completed' : 'current',
      },
      {
        id: 'details',
        title: 'Fault & photos',
        detail: `${photoFiles.length} photos attached`,
        status: stepIndex > 1 ? 'completed' : stepIndex === 1 ? 'current' : 'upcoming',
      },
      {
        id: 'address',
        title: 'Address & PIN',
        detail: activePin ? `PIN ${activePin}` : 'Validate 6-digit PIN',
        status:
          stepIndex === 2 && !pinValidFormat
            ? 'error'
            : stepIndex > 2
              ? 'completed'
              : stepIndex === 2
                ? 'current'
                : 'upcoming',
      },
      {
        id: 'window',
        title: 'IST window & review',
        detail: windowLabel,
        status: stepIndex === 3 ? 'current' : 'upcoming',
      },
    ],
    [selectedService, stepIndex, photoFiles.length, activePin, pinValidFormat, windowLabel],
  );

  const canContinue = () => {
    if (stepIndex === 0) return Boolean(selectedServiceId);
    if (stepIndex === 1) return title.trim().length >= 8 && description.trim().length >= 16;
    if (stepIndex === 2) {
      if (addressMode === 'saved') return Boolean(selectedAddressId);
      return customStreet.trim().length >= 5 && pinValidFormat;
    }
    if (stepIndex === 3) return Boolean(preferredDate) && nonEmergencyAck;
    return true;
  };

  const handleSubmitRequest = async () => {
    if (!selectedService || !preferredDate) return;
    setSubmitting(true);
    try {
      let resolvedAddressId = selectedAddressId;
      if (addressMode === 'custom') {
        const createdAddr = await apiRequest<UserAddressDto>('/customer/addresses', {
          method: 'POST',
          body: JSON.stringify({
            label: customLabel.trim() || 'Residence',
            streetLine1: customStreet.trim(),
            city: customCity.trim() || 'Bengaluru',
            state: 'Karnataka',
            pincode: customPin.trim(),
            isDefault: savedAddresses.length === 0,
          }),
        });
        resolvedAddressId = createdAddr.id;
      }

      const draft = await apiRequest<RepairRequestDto>('/repair-requests', {
        method: 'POST',
        body: JSON.stringify({
          serviceId: selectedService.id,
          addressId: resolvedAddressId,
          title: title.trim(),
          description: description.trim(),
          urgency: 'STANDARD',
          preferredDateIst: toIstDateString(preferredDate),
          preferredStartLocal: selectedWindow.start,
          preferredEndLocal: selectedWindow.end,
          submitImmediately: false,
        }),
      });

      for (const file of photoFiles) {
        const formData = new FormData();
        formData.append('file', file);
        await apiRequest(`/repair-requests/${draft.id}/photos`, {
          method: 'POST',
          body: formData,
        });
      }

      const submitted = await apiRequest<RepairRequestDto>(`/repair-requests/${draft.id}/submit`, {
        method: 'POST',
      });

      toast.success(
        `Request ${submitted.code} submitted (${submitted.candidatesOfferedCount} matched specialists notified)`,
      );
      router.push(`/customer/requests/${submitted.id}`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to submit request');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <WorkspaceShell
      title="New repair request"
      subtitle="4-step structured intake — street address stays masked until booking confirms"
      requiredRoles={['CUSTOMER']}
      navGroups={CUSTOMER_NAV_GROUPS}
      mobileStickyFooter={
        <div className="flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={stepIndex === 0 || submitting}
            onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
          >
            Back
          </Button>
          {stepIndex < 3 ? (
            <Button
              type="button"
              size="sm"
              className="flex-1"
              disabled={!canContinue() || loadingInit}
              onClick={() => setStepIndex((prev) => Math.min(3, prev + 1))}
            >
              Continue
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              className="flex-1"
              disabled={!canContinue() || submitting}
              onClick={() => void handleSubmitRequest()}
            >
              {submitting ? 'Publishing request...' : 'Publish repair request'}
            </Button>
          )}
        </div>
      }
    >
      {loadingInit ? (
        <Skeleton className="h-64 w-full rounded-[12px]" />
      ) : (
        <div className="space-y-6">
          <Stepper steps={steps} />

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-8">
              {stepIndex === 0 && (
                <div className="space-y-4">
                  <div>
                    <h2 className="text-base font-medium text-[var(--text-primary)]">
                      01 · Select catalog service
                    </h2>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      Requests match verified specialists carrying the required skill and covering
                      your PIN code.
                    </p>
                  </div>

                  <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[8px] border border-[var(--border-hairline)]">
                    {services.map((item) => {
                      const active = item.id === selectedServiceId;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedServiceId(item.id)}
                          className={`flex w-full items-start justify-between gap-4 px-4 py-3.5 text-left transition-colors ${
                            active
                              ? 'bg-[var(--accent-subtle)]'
                              : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]/40'
                          }`}
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                                {item.code}
                              </span>
                              <span className="text-sm font-medium text-[var(--text-primary)]">
                                {item.name}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                              {item.description}
                            </p>
                          </div>
                          <div className="shrink-0 text-right font-mono text-xs text-[var(--text-muted)]">
                            Visit <MoneyDisplay amount={item.defaultVisitFee} size="sm" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {stepIndex === 1 && (
                <div className="space-y-5">
                  <div>
                    <h2 className="text-base font-medium text-[var(--text-primary)]">
                      02 · Fault symptoms & diagnostic photos
                    </h2>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      Uploaded photos are automatically scrubbed of EXIF/GPS camera metadata before
                      storage.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="req-title">Issue headline (min 8 chars)</Label>
                    <Input
                      id="req-title"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Split AC cooling drop and indoor condensate drip"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="req-desc">Symptom & unit details (min 16 chars)</Label>
                    <Textarea
                      id="req-desc"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      maxLength={2000}
                      showCount
                      placeholder="Appliance brand, model tonnage, error code, noise or leak timing..."
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label>Diagnostic photos (max 4 · JPEG/PNG/WebP &lt; 5 MB)</Label>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]">
                        <ImagePlus className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>Attach photos</span>
                        <input
                          type="file"
                          className="sr-only"
                          accept=".png,.jpg,.jpeg,.webp"
                          multiple
                          disabled={photoFiles.length >= 4}
                          onChange={(e) => {
                            const files = Array.from(e.target.files ?? []);
                            setPhotoFiles((prev) => [...prev, ...files].slice(0, 4));
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {photoFiles.map((file, idx) => (
                        <div
                          key={`${file.name}-${idx}`}
                          className="flex items-center justify-between rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 px-3 py-2 text-xs"
                        >
                          <span className="truncate font-mono text-[var(--text-primary)]">
                            {file.name}
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove ${file.name}`}
                            onClick={() =>
                              setPhotoFiles((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          >
                            <X className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {stepIndex === 2 && (
                <div className="space-y-5">
                  <div>
                    <h2 className="text-base font-medium text-[var(--text-primary)]">
                      03 · Service address & PIN coverage validation
                    </h2>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      Technicians see city + 6-digit PIN only until booking confirms.
                    </p>
                  </div>

                  {savedAddresses.length > 0 && (
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={addressMode === 'saved' ? 'primary' : 'outline'}
                        onClick={() => setAddressMode('saved')}
                      >
                        Saved addresses ({savedAddresses.length})
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={addressMode === 'custom' ? 'primary' : 'outline'}
                        onClick={() => setAddressMode('custom')}
                      >
                        Enter new address
                      </Button>
                    </div>
                  )}

                  {addressMode === 'saved' && savedAddresses.length > 0 ? (
                    <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[8px] border border-[var(--border-hairline)]">
                      {savedAddresses.map((addr) => {
                        const active = addr.id === selectedAddressId;
                        return (
                          <button
                            key={addr.id}
                            type="button"
                            onClick={() => setSelectedAddressId(addr.id)}
                            className={`flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left transition-colors ${
                              active
                                ? 'bg-[var(--accent-subtle)]'
                                : 'hover:bg-[var(--bg-subtle)]/40'
                            }`}
                          >
                            <div>
                              <div className="text-sm font-medium text-[var(--text-primary)]">
                                {addr.label}
                              </div>
                              <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
                                {addr.streetLine1}, {addr.city}
                              </div>
                            </div>
                            <span className="font-mono text-xs tabular-nums text-[var(--text-primary)]">
                              {addr.pincode}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="custom-label">Label</Label>
                        <Input
                          id="custom-label"
                          value={customLabel}
                          onChange={(e) => setCustomLabel(e.target.value)}
                          placeholder="Home"
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="custom-street">Flat, street & landmark</Label>
                        <Input
                          id="custom-street"
                          value={customStreet}
                          onChange={(e) => setCustomStreet(e.target.value)}
                          placeholder="Flat 402, 4th Block, Koramangala"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="custom-pin">6-digit PIN code</Label>
                        <Input
                          id="custom-pin"
                          inputMode="numeric"
                          maxLength={6}
                          value={customPin}
                          onChange={(e) =>
                            setCustomPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                          }
                          className="font-mono tabular-nums"
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="custom-city">City</Label>
                        <Input
                          id="custom-city"
                          value={customCity}
                          onChange={(e) => setCustomCity(e.target.value)}
                        />
                      </div>
                    </div>
                  )}

                  {pinValidFormat && coverage?.isServiceable ? (
                    <Alert tone="positive">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                        <span>
                          PIN <span className="font-mono">{activePin}</span> currently has{' '}
                          {coverage.verifiedTechniciansCount} verified technicians active.
                        </span>
                      </div>
                    </Alert>
                  ) : (
                    <Alert tone="neutral">
                      <div className="flex items-center gap-2">
                        <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                        <span>
                          {pinValidFormat
                            ? `PIN ${activePin} has 0 KYC-approved specialists yet — you can still publish as a demand lead.`
                            : 'Enter a valid 6-digit Indian PIN code.'}
                        </span>
                      </div>
                    </Alert>
                  )}
                </div>
              )}

              {stepIndex === 3 && (
                <div className="space-y-5">
                  <div>
                    <h2 className="text-base font-medium text-[var(--text-primary)]">
                      04 · Preferred IST visit window & confirmation
                    </h2>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      All arrival bands operate strictly in Asia/Kolkata (IST).
                    </p>
                  </div>

                  <div className="grid gap-6 md:grid-cols-2">
                    <div>
                      <Label className="mb-2 block">Preferred date (IST)</Label>
                      <Calendar
                        mode="single"
                        selected={preferredDate}
                        onSelect={setPreferredDate}
                        disabled={{ before: new Date(new Date().setHours(0, 0, 0, 0)) }}
                      />
                    </div>

                    <div className="space-y-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="ist-window">Preferred IST arrival band</Label>
                        <Select value={windowLabel} onValueChange={setWindowLabel}>
                          <SelectTrigger id="ist-window">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {IST_WINDOWS.map((slot) => (
                              <SelectItem key={slot.label} value={slot.label}>
                                {slot.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 p-4 text-xs leading-5 text-[var(--text-secondary)]">
                        <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                          <Shield
                            className="h-4 w-4 text-[var(--accent-primary)]"
                            strokeWidth={1.5}
                          />
                          Non-emergency acknowledgement
                        </div>
                        <p className="mt-1.5">
                          If you smell active LPG/natural gas or have an electrical fire, contact
                          emergency utilities immediately instead of submitting a repair quote
                          request.
                        </p>
                        <div className="mt-3 flex items-start gap-2.5">
                          <Checkbox
                            id="non-emergency-ack"
                            checked={nonEmergencyAck}
                            onCheckedChange={(checked) => setNonEmergencyAck(checked === true)}
                            className="mt-0.5"
                          />
                          <Label
                            htmlFor="non-emergency-ack"
                            className="text-xs font-normal leading-4 text-[var(--text-primary)]"
                          >
                            I confirm this is a standard non-emergency residential repair request
                          </Label>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-6 hidden items-center justify-between border-t border-[var(--border-hairline)] pt-5 lg:flex">
                <Button
                  type="button"
                  variant="outline"
                  disabled={stepIndex === 0 || submitting}
                  onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                >
                  Back
                </Button>
                {stepIndex < 3 ? (
                  <Button
                    type="button"
                    disabled={!canContinue()}
                    onClick={() => setStepIndex((prev) => Math.min(3, prev + 1))}
                  >
                    Continue to step {String(stepIndex + 2).padStart(2, '0')}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    disabled={!canContinue() || submitting}
                    onClick={() => void handleSubmitRequest()}
                  >
                    {submitting ? 'Publishing request...' : 'Publish repair request'}
                  </Button>
                )}
              </div>
            </div>

            <aside className="lg:col-span-4">
              <div className="sticky top-20 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
                  <span className="text-sm font-medium text-[var(--text-primary)]">
                    Intake summary
                  </span>
                  <StatusDot tone={pinValidFormat ? 'positive' : 'warning'}>
                    {pinValidFormat ? `PIN ${activePin} ready` : 'PIN check'}
                  </StatusDot>
                </div>
                <dl className="mt-4 space-y-3 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">Service</dt>
                    <dd className="text-right font-medium text-[var(--text-primary)]">
                      {selectedService?.name ?? '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">Masked locality</dt>
                    <dd className="inline-flex items-center gap-1 font-mono tabular-nums text-[var(--text-primary)]">
                      <MapPin className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                      PIN {activePin || '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">IST window</dt>
                    <dd className="font-mono tabular-nums text-[var(--text-primary)]">
                      {preferredDate ? toIstDateString(preferredDate) : '—'} · {windowLabel}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">Photos</dt>
                    <dd className="font-mono tabular-nums text-[var(--text-primary)]">
                      {photoFiles.length} attached
                    </dd>
                  </div>
                </dl>
              </div>
            </aside>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}

export default function CustomerNewRequestPage() {
  return (
    <Suspense fallback={null}>
      <WizardInner />
    </Suspense>
  );
}
