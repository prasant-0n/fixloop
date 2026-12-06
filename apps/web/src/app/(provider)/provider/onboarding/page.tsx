'use client';

import { useState } from 'react';
import { Building2, FileCheck2 } from 'lucide-react';
import { Alert, Button, Input, Label, StatusDot } from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { PROVIDER_NAV_GROUPS } from '@/lib/workspace-data';

export default function ProviderOnboardingPage() {
  const [legalName, setLegalName] = useState('CoolCare Workshop Services LLP');
  const [gstin, setGstin] = useState('29AABCF4812K1Z5');
  const [city, setCity] = useState('Bengaluru');

  return (
    <WorkspaceShell
      title="Organization business KYC"
      subtitle="Legal entity documents and GST registration verified by FixLoop Operations"
      requiredRoles={['PROVIDER_MANAGER']}
      navGroups={PROVIDER_NAV_GROUPS}
      headerMeta={<StatusDot tone="positive">ORG-104 Verified</StatusDot>}
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            toast.success('Organization profile update queued for review');
          }}
          className="space-y-4 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-7"
        >
          <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
            <Building2 className="h-4 w-4 text-[var(--accent-primary)]" strokeWidth={1.5} />
            <span>Registered business identity</span>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="org-legal">Legal business name</Label>
            <Input
              id="org-legal"
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="org-gstin">GSTIN</Label>
              <Input
                id="org-gstin"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                className="font-mono tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="org-city">Primary operating city</Label>
              <Input id="org-city" value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
          </div>

          <Alert tone="positive">
            Entity KYC approved. Editing GSTIN or legal name re-opens verification inspection in the
            Admin queue.
          </Alert>

          <Button type="submit" size="sm">
            Save organization details
          </Button>
        </form>

        <aside className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-5">
          <h2 className="text-sm font-medium text-[var(--text-primary)]">Submitted documents</h2>
          <div className="mt-4 divide-y divide-[var(--border-hairline)] text-xs">
            {[
              { name: 'GST Registration Certificate', file: 'coolcare_gstin_2026.pdf' },
              { name: 'Shop & Establishment License', file: 'bbmp_trade_license.pdf' },
              { name: 'Cancelled Business Cheque', file: 'icici_corp_cheque.png' },
            ].map((doc) => (
              <div key={doc.name} className="flex items-center justify-between py-3">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                  <div>
                    <div className="font-medium text-[var(--text-primary)]">{doc.name}</div>
                    <div className="font-mono text-[var(--text-muted)]">{doc.file}</div>
                  </div>
                </div>
                <StatusDot tone="positive">Verified</StatusDot>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </WorkspaceShell>
  );
}
