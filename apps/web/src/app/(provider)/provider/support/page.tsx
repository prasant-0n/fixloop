'use client';

import { SupportDisputesDesk } from '@/components/support-disputes-desk';
import { WorkspaceShell } from '@/components/workspace-shell';
import { PROVIDER_NAV_GROUPS } from '@/lib/workspace-data';

export default function ProviderSupportPage() {
  return (
    <WorkspaceShell
      title="Organization support"
      subtitle="Provider dispatch escalations, tickets, and booking dispute cases"
      requiredRoles={['PROVIDER_MANAGER']}
      navGroups={PROVIDER_NAV_GROUPS}
    >
      <SupportDisputesDesk />
    </WorkspaceShell>
  );
}
