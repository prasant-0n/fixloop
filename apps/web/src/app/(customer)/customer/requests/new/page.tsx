'use client';

import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, CheckCircle2, ImagePlus, MapPin, Shield, X } from 'lucide-react';
import {
  Alert,
  Button,
  Calendar,
  Checkbox,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusDot,
  Stepper,
  Textarea,
  type StepItem,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { CUSTOMER_NAV_GROUPS } from '@/lib/workspace-data';

const CATEGORIES = [
  {
    id: 'ac',
    name: 'AC & HVAC Repair',
    hint: 'Split/window service, drainage blocks, PCB diagnostics, cooling issues',
    inspectionBand: 'INR 350.00',
  },
  {
    id: 'electrical',
    name: 'Home Electrical',
    hint: 'Distribution board MCB trips, inverter wiring, switchboards, fan faults',
    inspectionBand: 'INR 199.00',
  },
  {
    id: 'plumbing',
    name: 'Plumbing',
    hint: 'Concealed leaks, cartridge/valve replacement, drain pressure faults',
    inspectionBand: 'INR 249.00',
  },
  {
    id: 'appliance',
    name: 'Home Appliance Repair',
    hint: 'Washing machines, refrigerators, microwaves, RO purifiers',
    inspectionBand: 'INR 250.00',
  },
] as const;

const IST_WINDOWS = [
  '10:00 – 12:00 IST',
  '12:00 – 14:00 IST',
  '14:30 – 16:30 IST',
  '17:00 – 19:00 IST',
] as const;

const SAVED_ADDRESSES = [
  {
    id: 'addr-1',
    label: 'Home · Koramangala',
    street: 'Flat 402, 4th Block, Koramangala, Bengaluru',
    pinCode: '560034',
    covered: true,
  },
  {
    id: 'addr-2',
    label: 'Parents · Indiranagar',
    street: '18, 12th Main Road, HAL 2nd Stage, Indiranagar',
    pinCode: '560038',
    covered: true,
  },
] as const;

const SUPPORTED_PINS = new Set(['560034', '560038', '560102', '411001', '500081']);

function WizardInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialPin = searchParams.get('pin') ?? '560034';
  const initialCat = searchParams.get('category') ?? 'ac';

  const [stepIndex, setStepIndex] = useState(0);
  const [category, setCategory] = useState(
    CATEGORIES.some((c) => c.id === initialCat) ? initialCat : 'ac',
  );
  const [title, setTitle] = useState('Split AC indoor unit cooling drop and condensate drip');
  const [description, setDescription] = useState(
    'Outdoor fan turns on normally, indoor airflow is weak after 20 minutes and minor dripping occurs along right pipe tray.',
  );
  const [attachments, setAttachments] = useState<string[]>([
    'indoor_coil_panel.jpg',
    'outdoor_unit_plate.jpg',
  ]);
  const [addressMode, setAddressMode] = useState<'saved' | 'custom'>('saved');
  const [selectedAddressId, setSelectedAddressId] = useState<string>(SAVED_ADDRESSES[0].id);
  const [customStreet, setCustomStreet] = useState('');
  const [customPin, setCustomPin] = useState(initialPin);
  const [preferredDate, setPreferredDate] = useState<Date | undefined>(() => new Date());
  const [preferredWindow, setPreferredWindow] = useState<string>(IST_WINDOWS[2]);
  const [nonEmergencyAck, setNonEmergencyAck] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const selectedAddress =
    SAVED_ADDRESSES.find((addr) => addr.id === selectedAddressId) ?? SAVED_ADDRESSES[0];
  const activePin = addressMode === 'saved' ? selectedAddress.pinCode : customPin.trim();
  const activePinValid = /^\d{6}$/.test(activePin) && SUPPORTED_PINS.has(activePin);

  const selectedCategoryObj = CATEGORIES.find((c) => c.id === category) ?? CATEGORIES[0];

  const steps: StepItem[] = useMemo(
    () => [
      {
        id: 'cat',
        title: 'Category',
        detail: selectedCategoryObj.name,
        status: stepIndex > 0 ? 'completed' : 'current',
      },
      {
        id: 'details',
        title: 'Fault & photos',
        detail: `${attachments.length} photos attached`,
        status: stepIndex > 1 ? 'completed' : stepIndex === 1 ? 'current' : 'upcoming',
      },
      {
        id: 'address',
        title: 'Address & PIN',
        detail: activePin ? `PIN ${activePin}` : 'Validate 6-digit PIN',
        status:
          stepIndex === 2 && !activePinValid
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
        detail: preferredWindow,
        status: stepIndex === 3 ? 'current' : 'upcoming',
      },
    ],
    [
      selectedCategoryObj.name,
      stepIndex,
      attachments.length,
      activePin,
      activePinValid,
      preferredWindow,
    ],
  );

  const canContinue = () => {
    if (stepIndex === 1) return title.trim().length >= 8 && description.trim().length >= 16;
    if (stepIndex === 2) {
      if (addressMode === 'saved') return true;
      return customStreet.trim().length >= 8 && activePinValid;
    }
    if (stepIndex === 3) return Boolean(preferredDate) && nonEmergencyAck;
    return true;
  };

  const handleSubmitRequest = async () => {
    setSubmitting(true);
    await new Promise((resolve) => setTimeout(resolve, 650));
    setSubmitting(false);
    toast.success('Repair request published to verified workshops in PIN ' + activePin);
    router.push('/customer/requests/req-2041');
  };

  return (
    <WorkspaceShell
      title="New repair request"
      subtitle="4-step structured intake — street address stays masked until you lock a booking"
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
              disabled={!canContinue()}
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
              {submitting ? 'Publishing request' : 'Publish repair request'}
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-6">
        <Stepper steps={steps} />

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Wizard Main Canvas */}
          <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-8">
            {stepIndex === 0 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-medium text-[var(--text-primary)]">
                    01 · Select service trade category
                  </h2>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Requests route strictly to verified technicians active in this trade and your
                    PIN cluster.
                  </p>
                </div>

                <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[8px] border border-[var(--border-hairline)]">
                  {CATEGORIES.map((item) => {
                    const active = item.id === category;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setCategory(item.id)}
                        className={`flex w-full items-start justify-between gap-4 px-4 py-3.5 text-left transition-colors ${
                          active
                            ? 'bg-[var(--accent-subtle)]'
                            : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]/40'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-[var(--text-primary)]">
                              {item.name}
                            </span>
                            {active && (
                              <span
                                className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{item.hint}</p>
                        </div>
                        <span className="shrink-0 font-mono text-xs tabular-nums text-[var(--text-muted)]">
                          Visit from {item.inspectionBand}
                        </span>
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
                    Clear fault notes and up to 4 symptom photos help technicians submit accurate
                    fixed quotes.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="req-title">Issue headline</Label>
                  <Input
                    id="req-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Short description of symptom"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="req-desc">Symptom & unit details</Label>
                  <Textarea
                    id="req-desc"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    maxLength={500}
                    showCount
                    placeholder="Appliance brand, error code, noise or leak timing..."
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>Diagnostic photos (max 4 · JPEG/PNG &lt; 5 MB)</Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={attachments.length >= 4}
                      onClick={() =>
                        setAttachments((prev) => [...prev, `symptom_photo_${prev.length + 1}.jpg`])
                      }
                    >
                      <ImagePlus className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Add sample photo
                    </Button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {attachments.map((file) => (
                      <div
                        key={file}
                        className="flex items-center justify-between rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 px-3 py-2 text-xs"
                      >
                        <span className="truncate font-mono text-[var(--text-primary)]">
                          {file}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${file}`}
                          onClick={() =>
                            setAttachments((prev) => prev.filter((item) => item !== file))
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
                    Technicians only see locality + 6-digit PIN during quoting. Full address unlocks
                    on booking confirmation.
                  </p>
                </div>

                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={addressMode === 'saved' ? 'primary' : 'outline'}
                    onClick={() => setAddressMode('saved')}
                  >
                    Saved addresses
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

                {addressMode === 'saved' ? (
                  <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[8px] border border-[var(--border-hairline)]">
                    {SAVED_ADDRESSES.map((addr) => {
                      const active = addr.id === selectedAddressId;
                      return (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => setSelectedAddressId(addr.id)}
                          className={`flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left transition-colors ${
                            active ? 'bg-[var(--accent-subtle)]' : 'hover:bg-[var(--bg-subtle)]/40'
                          }`}
                        >
                          <div>
                            <div className="text-sm font-medium text-[var(--text-primary)]">
                              {addr.label}
                            </div>
                            <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
                              {addr.street}
                            </div>
                          </div>
                          <span className="font-mono text-xs tabular-nums text-[var(--text-primary)]">
                            {addr.pinCode}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="custom-street">Flat, street & landmark</Label>
                      <Input
                        id="custom-street"
                        value={customStreet}
                        onChange={(e) => setCustomStreet(e.target.value)}
                        placeholder="Flat 3B, 14th Cross, Koramangala"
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
                  </div>
                )}

                {activePinValid ? (
                  <Alert tone="positive">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                      <span>
                        PIN <span className="font-mono">{activePin}</span> is covered by verified{' '}
                        {selectedCategoryObj.name} specialists.
                      </span>
                    </div>
                  </Alert>
                ) : (
                  <Alert tone="danger">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                      <span>
                        PIN {activePin || '—'} is outside active pilot serviceability (try 560034,
                        560038, 560102, 411001, or 500081).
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
                    All times operate in Asia/Kolkata (IST). FixLoop does not dispatch emergency
                    fire, gas-leak, or medical callouts.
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
                      <Select value={preferredWindow} onValueChange={setPreferredWindow}>
                        <SelectTrigger id="ist-window">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {IST_WINDOWS.map((slot) => (
                            <SelectItem key={slot} value={slot}>
                              {slot}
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
                  {submitting ? 'Publishing request' : 'Publish repair request'}
                </Button>
              )}
            </div>
          </div>

          {/* Sticky Live Intake Summary */}
          <aside className="lg:col-span-4">
            <div className="sticky top-20 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
                <span className="text-sm font-medium text-[var(--text-primary)]">
                  Intake summary
                </span>
                <StatusDot tone={activePinValid ? 'positive' : 'warning'}>
                  {activePinValid ? `PIN ${activePin} ready` : 'PIN check'}
                </StatusDot>
              </div>
              <dl className="mt-4 space-y-3 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--text-muted)]">Trade</dt>
                  <dd className="font-medium text-[var(--text-primary)]">
                    {selectedCategoryObj.name}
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
                    {preferredWindow}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--text-muted)]">Attachments</dt>
                  <dd className="font-mono tabular-nums text-[var(--text-primary)]">
                    {attachments.length} files
                  </dd>
                </div>
              </dl>
              <p className="mt-5 border-t border-[var(--border-hairline)] pt-3 text-xs leading-5 text-[var(--text-secondary)]">
                You will receive comparable line-item INR quotes from active local workshops before
                choosing a booking slot.
              </p>
            </div>
          </aside>
        </div>
      </div>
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
