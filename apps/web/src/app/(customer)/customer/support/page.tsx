'use client';

import { SupportDisputesDesk } from '@/components/support-disputes-desk';
import { WorkspaceShell } from '@/components/workspace-shell';
import { CUSTOMER_NAV_GROUPS } from '@/lib/workspace-data';

export default function CustomerSupportPage() {
  return (
    <WorkspaceShell
      title="Disputes & support"
      subtitle="Support tickets, SLA status, and independent booking disputes"
      requiredRoles={['CUSTOMER']}
      navGroups={CUSTOMER_NAV_GROUPS}
    >
      <SupportDisputesDesk />
    </WorkspaceShell>
  );
}
