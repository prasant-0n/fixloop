'use client';

import { useCallback, useEffect, useState } from 'react';
import type { SystemPolicyDto } from '@fixloop/contracts';
import { Alert, Button, Input, Label, SkeletonSplitPane, StatusDot, Textarea } from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { ADMIN_NAV_GROUPS } from '@/lib/workspace-data';

export default function AdminPolicySettingsPage() {
  const [policies, setPolicies] = useState<SystemPolicyDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [draftRules, setDraftRules] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const loadPolicies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ policies: SystemPolicyDto[] }>('/admin/policies');
      setPolicies(res.policies);
      const initialRules: Record<string, string> = {};
      for (const p of res.policies) {
        initialRules[p.policyKey] = JSON.stringify(p.rules, null, 2);
      }
      setDraftRules(initialRules);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load system policies');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPolicies();
  }, [loadPolicies]);

  const handleSave = async (policyKey: string) => {
    const rawJson = draftRules[policyKey] ?? '{}';
    const reason = (reasons[policyKey] ?? '').trim();
    if (reason.length < 10) {
      toast.error('Audit reason must be at least 10 characters');
      return;
    }

    let parsedRules: Record<string, unknown>;
    try {
      parsedRules = JSON.parse(rawJson) as Record<string, unknown>;
    } catch {
      toast.error('Rules must be valid JSON object');
      return;
    }

    setSavingKey(policyKey);
    try {
      const updated = await apiRequest<SystemPolicyDto>(`/admin/policies/${policyKey}`, {
        method: 'PATCH',
        body: JSON.stringify({ rules: parsedRules, reason }),
      });
      setPolicies((prev) => prev.map((p) => (p.policyKey === updated.policyKey ? updated : p)));
      setDraftRules((prev) => ({ ...prev, [policyKey]: JSON.stringify(updated.rules, null, 2) }));
      setReasons((prev) => ({ ...prev, [policyKey]: '' }));
      toast.success(`Policy ${updated.policyKey} bumped to v${updated.version}`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update policy');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <WorkspaceShell
      title="Platform policy settings"
      subtitle="Versioned SLA guardrails, warranty baselines, and anti-abuse thresholds with mandatory audit reasons"
      requiredRoles={['ADMIN', 'SUPER_ADMIN']}
      navGroups={ADMIN_NAV_GROUPS}
    >
      {error && <Alert tone="danger">{error}</Alert>}

      {loading ? (
        <SkeletonSplitPane />
      ) : (
        <div className="space-y-5">
          {policies.map((policy) => (
            <div
              key={policy.id}
              className="max-w-3xl space-y-4 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                <div>
                  <h2 className="text-sm font-medium text-[var(--text-primary)]">{policy.title}</h2>
                  <p className="font-mono text-xs text-[var(--text-muted)]">
                    {policy.policyKey} · v{policy.version}
                  </p>
                </div>
                <StatusDot tone="positive">Active version</StatusDot>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={`rules-${policy.policyKey}`}>Policy rules JSON</Label>
                <Textarea
                  id={`rules-${policy.policyKey}`}
                  rows={5}
                  value={draftRules[policy.policyKey] ?? ''}
                  onChange={(e) =>
                    setDraftRules((prev) => ({ ...prev, [policy.policyKey]: e.target.value }))
                  }
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={`reason-${policy.policyKey}`}>
                  Mandatory audit reason (min 10 chars)
                </Label>
                <Input
                  id={`reason-${policy.policyKey}`}
                  value={reasons[policy.policyKey] ?? ''}
                  onChange={(e) =>
                    setReasons((prev) => ({ ...prev, [policy.policyKey]: e.target.value }))
                  }
                  placeholder="Describe why policy version is changing..."
                />
              </div>

              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  disabled={
                    savingKey === policy.policyKey ||
                    (reasons[policy.policyKey] ?? '').trim().length < 10
                  }
                  onClick={() => void handleSave(policy.policyKey)}
                >
                  {savingKey === policy.policyKey
                    ? 'Publishing new version...'
                    : `Save ${policy.policyKey} v${policy.version + 1}`}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
