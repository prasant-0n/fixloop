'use client';

import { useState } from 'react';
import { Button, Checkbox, Input, Label, MoneyDisplay } from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { PROVIDER_NAV_GROUPS } from '@/lib/workspace-data';

export default function ProviderServicesPage() {
  const [offerings, setOfferings] = useState([
    { id: 'ac', name: 'AC and HVAC Repair', enabled: true, visitFee: '350.00' },
    { id: 'appliance', name: 'Home Appliance Repair', enabled: true, visitFee: '300.00' },
    { id: 'electrical', name: 'Home Electrical', enabled: false, visitFee: '250.00' },
  ]);
  const [pins, setPins] = useState('560034, 560038, 560095, 560102');

  return (
    <WorkspaceShell
      title="Service offerings & coverage"
      subtitle="Organization trade categories, standardized visit fees, and serviceable PIN clusters"
      requiredRoles={['PROVIDER_MANAGER']}
      navGroups={PROVIDER_NAV_GROUPS}
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <h2 className="text-sm font-medium text-[var(--text-primary)]">
            Enabled organization trades
          </h2>
          <div className="mt-4 divide-y divide-[var(--border-hairline)]">
            {offerings.map((item, idx) => (
              <div key={item.id} className="flex items-center justify-between gap-4 py-3.5">
                <div className="flex items-center gap-3">
                  <Checkbox
                    id={`org-trade-${item.id}`}
                    checked={item.enabled}
                    onCheckedChange={(checked) =>
                      setOfferings((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, enabled: checked === true } : row,
                        ),
                      )
                    }
                  />
                  <Label htmlFor={`org-trade-${item.id}`}>{item.name}</Label>
                </div>
                <MoneyDisplay amount={item.visitFee} size="sm" />
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <h2 className="text-sm font-medium text-[var(--text-primary)]">
            Organization PIN cluster list
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Comma-separated 6-digit Indian PIN codes served by CoolCare Workshop.
          </p>
          <div className="mt-4 space-y-3">
            <Input
              value={pins}
              onChange={(e) => setPins(e.target.value)}
              className="font-mono text-xs tabular-nums"
            />
            <Button
              type="button"
              size="sm"
              onClick={() => toast.success('Organization coverage & offerings updated')}
            >
              Save organization coverage
            </Button>
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
}
