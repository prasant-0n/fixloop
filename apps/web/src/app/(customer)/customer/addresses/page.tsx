'use client';

import { useState } from 'react';
import { MapPin, Plus } from 'lucide-react';
import {
  Button,
  Input,
  Label,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  StatusDot,
} from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { CUSTOMER_NAV_GROUPS } from '@/lib/workspace-data';

interface SavedAddressItem {
  id: string;
  label: string;
  street: string;
  pinCode: string;
  city: string;
  isDefault: boolean;
}

const INITIAL_ADDRESSES: SavedAddressItem[] = [
  {
    id: 'addr-1',
    label: 'Home · Koramangala',
    street: 'Flat 402, 4th Block, Koramangala',
    pinCode: '560034',
    city: 'Bengaluru',
    isDefault: true,
  },
  {
    id: 'addr-2',
    label: 'Parents · Indiranagar',
    street: '18, 12th Main Road, HAL 2nd Stage',
    pinCode: '560038',
    city: 'Bengaluru',
    isDefault: false,
  },
];

export default function CustomerAddressesPage() {
  const [addresses, setAddresses] = useState(INITIAL_ADDRESSES);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [street, setStreet] = useState('');
  const [pinCode, setPinCode] = useState('560102');
  const [city, setCity] = useState('Bengaluru');

  const addAddress = (e: React.FormEvent) => {
    e.preventDefault();
    setAddresses((prev) => [
      ...prev,
      {
        id: `addr-${Date.now()}`,
        label,
        street,
        pinCode,
        city,
        isDefault: false,
      },
    ]);
    setLabel('');
    setStreet('');
    setSheetOpen(false);
    toast.success('Address saved with DPDP masking rules');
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
                  {addr.street}, {addr.city}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <span className="font-mono text-xs tabular-nums text-[var(--text-primary)]">
                PIN {addr.pinCode}
              </span>
              {!addr.isDefault && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setAddresses((prev) =>
                      prev.map((item) => ({ ...item, isDefault: item.id === addr.id })),
                    )
                  }
                >
                  Set default
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Add residential service address</SheetTitle>
            <SheetDescription>
              6-digit PIN validates active FixLoop pilot coverage before saving.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={addAddress} className="flex flex-1 flex-col">
            <SheetBody className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="addr-label">Label</Label>
                <Input
                  id="addr-label"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Office · HSR Layout"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="addr-street">Street & apartment</Label>
                <Input
                  id="addr-street"
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  placeholder="27th Main Road, Sector 1"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="addr-pin">PIN code</Label>
                  <Input
                    id="addr-pin"
                    inputMode="numeric"
                    maxLength={6}
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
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
              <Button type="button" variant="outline" onClick={() => setSheetOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save address</Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </WorkspaceShell>
  );
}
