'use client';

import { useCallback, useEffect, useState } from 'react';
import type { UserAddressDto } from '@fixloop/contracts';
import { MapPin, Plus, Trash2 } from 'lucide-react';
import {
  Alert,
  Button,
  EmptyState,
  Input,
  Label,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Skeleton,
  StatusDot,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { CUSTOMER_NAV_GROUPS } from '@/lib/workspace-data';

export default function CustomerAddressesPage() {
  const [addresses, setAddresses] = useState<UserAddressDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [label, setLabel] = useState('');
  const [streetLine1, setStreetLine1] = useState('');
  const [landmark, setLandmark] = useState('');
  const [pincode, setPincode] = useState('560034');
  const [city, setCity] = useState('Bengaluru');

  const fetchAddresses = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiRequest<{ addresses: UserAddressDto[] }>('/customer/addresses');
      setAddresses(data.addresses);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Unable to load addresses';
      setLoadError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAddresses();
  }, [fetchAddresses]);

  const addAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await apiRequest<UserAddressDto>('/customer/addresses', {
        method: 'POST',
        body: JSON.stringify({
          label,
          streetLine1,
          landmark: landmark.trim() || null,
          pincode,
          city,
          state: 'Karnataka',
          isDefault: addresses.length === 0,
        }),
      });
      setAddresses((prev) =>
        created.isDefault
          ? [created, ...prev.map((item) => ({ ...item, isDefault: false }))]
          : [created, ...prev],
      );
      setLabel('');
      setStreetLine1('');
      setLandmark('');
      setSheetOpen(false);
      toast.success('Address saved with DPDP masking rules');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to save address');
    } finally {
      setSubmitting(false);
    }
  };

  const setDefaultAddress = async (addressId: string) => {
    setBusyId(addressId);
    try {
      await apiRequest<UserAddressDto>(`/customer/addresses/${addressId}`, {
        method: 'PATCH',
        body: JSON.stringify({ isDefault: true }),
      });
      await fetchAddresses();
      toast.success('Default service address updated');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update default');
    } finally {
      setBusyId(null);
    }
  };

  const deleteAddress = async (addressId: string) => {
    setBusyId(addressId);
    try {
      await apiRequest(`/customer/addresses/${addressId}`, { method: 'DELETE' });
      setAddresses((prev) => prev.filter((item) => item.id !== addressId));
      toast.success('Address removed');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to remove address');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <WorkspaceShell
      title="Saved addresses"
      subtitle="Residential street addresses stay hidden during quoting until a booking confirms"
      requiredRoles={['CUSTOMER']}
      navGroups={CUSTOMER_NAV_GROUPS}
      headerMeta={
        <Button type="button" size="sm" onClick={() => setSheetOpen(true)}>
          <Plus className="h-4 w-4" strokeWidth={1.5} />
          Add address
        </Button>
      }
    >
      {loadError && (
        <Alert tone="danger" className="mb-4">
          {loadError}
        </Alert>
      )}

      {loading ? (
        <div className="space-y-2.5" aria-hidden="true">
          <Skeleton className="h-16 w-full rounded-[12px]" />
          <Skeleton className="h-16 w-full rounded-[12px]" />
          <Skeleton className="h-16 w-full rounded-[12px]" />
        </div>
      ) : addresses.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="No saved service addresses"
          description="Save a residential address and 6-digit PIN code so repair requests match eligible nearby technicians."
          action={
            <Button type="button" size="sm" onClick={() => setSheetOpen(true)}>
              Add first address
            </Button>
          }
        />
      ) : (
        <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
            >
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                <div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-medium text-[var(--text-primary)]">
                      {addr.label}
                    </span>
                    {addr.isDefault && <StatusDot tone="positive">Default</StatusDot>}
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {addr.streetLine1}
                    {addr.landmark ? `, ${addr.landmark}` : ''}, {addr.city}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs tabular-nums text-[var(--text-primary)]">
                  PIN {addr.pincode}
                </span>
                {!addr.isDefault && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyId === addr.id}
                    onClick={() => void setDefaultAddress(addr.id)}
                  >
                    Set default
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Delete ${addr.label}`}
                  disabled={busyId === addr.id}
                  onClick={() => void deleteAddress(addr.id)}
                >
                  <Trash2 className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Add residential service address</SheetTitle>
            <SheetDescription>
              6-digit PIN validates active FixLoop pilot coverage before saving.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={(e) => void addAddress(e)} className="flex flex-1 flex-col">
            <SheetBody className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="addr-label">Label</Label>
                <Input
                  id="addr-label"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Home · Koramangala"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="addr-street">Street and flat number</Label>
                <Input
                  id="addr-street"
                  value={streetLine1}
                  onChange={(e) => setStreetLine1(e.target.value)}
                  placeholder="Flat 402, 4th Block Koramangala"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="addr-landmark">Landmark (optional)</Label>
                <Input
                  id="addr-landmark"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="Near BDA Complex"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="addr-pin">PIN code</Label>
                  <Input
                    id="addr-pin"
                    inputMode="numeric"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="font-mono tabular-nums"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="addr-city">City</Label>
                  <Input
                    id="addr-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    required
                  />
                </div>
              </div>
            </SheetBody>
            <SheetFooter>
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setSheetOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting || pincode.length !== 6}>
                {submitting ? 'Saving address' : 'Save address'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </WorkspaceShell>
  );
}
