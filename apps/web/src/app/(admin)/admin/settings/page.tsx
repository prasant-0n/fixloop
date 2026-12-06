'use client';

import { useState } from 'react';
import { Button, Input, Label } from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ADMIN_NAV_GROUPS } from '@/lib/workspace-data';

export default function AdminPolicySettingsPage() {
  const [assignmentSlaMins, setAssignmentSlaMins] = useState('120');
  const [maxQuotesPerTech, setMaxQuotesPerTech] = useState('10');
  const [pilotPins, setPilotPins] = useState('560034, 560038, 560102, 411001, 500081');

  return (
    <WorkspaceShell
      title="Platform policy settings"
      subtitle="Runtime SLA rules, concurrency caps, and active PIN cluster boundaries"
      requiredRoles={['ADMIN', 'SUPER_ADMIN']}
      navGroups={ADMIN_NAV_GROUPS}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          toast.success('Policy configuration updated and audited');
        }}
        className="max-w-2xl space-y-5 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="sla-mins">Provider assignment SLA (minutes)</Label>
            <Input
              id="sla-mins"
              type="number"
              value={assignmentSlaMins}
              onChange={(e) => setAssignmentSlaMins(e.target.value)}
              className="font-mono tabular-nums"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="quote-cap">Max active quotes per technician</Label>
            <Input
              id="quote-cap"
              type="number"
              value={maxQuotesPerTech}
              onChange={(e) => setMaxQuotesPerTech(e.target.value)}
              className="font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="pilot-pins">Active pilot PIN clusters</Label>
          <Input
            id="pilot-pins"
            value={pilotPins}
            onChange={(e) => setPilotPins(e.target.value)}
            className="font-mono text-xs tabular-nums"
          />
        </div>

        <div className="flex justify-end border-t border-[var(--border-hairline)] pt-4">
          <Button type="submit" size="sm">
            Save policy settings
          </Button>
        </div>
      </form>
    </WorkspaceShell>
  );
}
