'use client';

import { SupportDisputesDesk } from '@/components/support-disputes-desk';
import { WorkspaceShell } from '@/components/workspace-shell';
import { TECHNICIAN_NAV_GROUPS } from '@/lib/workspace-data';

export default function TechnicianSupportPage() {
  return (
    <WorkspaceShell
      title="Technician support"
      subtitle="Field assistance, verification escalations, and booking disputes"
      requiredRoles={['TECHNICIAN']}
      navGroups={TECHNICIAN_NAV_GROUPS}
    >
      <SupportDisputesDesk />
    </WorkspaceShell>
  );
}
