'use client';

import { useCallback, useEffect, useState } from 'react';
import type { TechnicianProfileDto } from '@fixloop/contracts';
import { X } from 'lucide-react';
import { Button, Checkbox, Input, Label, SkeletonSplitPane } from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { TECHNICIAN_NAV_GROUPS } from '@/lib/workspace-data';

const ALL_TRADES: ReadonlyArray<{ skillKey: string; skillName: string }> = [
  { skillKey: 'ac-hvac', skillName: 'AC and HVAC Repair' },
  { skillKey: 'electrical', skillName: 'Home Electrical' },
  { skillKey: 'plumbing', skillName: 'Plumbing' },
  { skillKey: 'appliance-repair', skillName: 'Home Appliance Repair' },
];

export default function TechnicianSkillsPage() {
  const [loading, setLoading] = useState(true);
  const [savingSkills, setSavingSkills] = useState(false);
  const [savingPins, setSavingPins] = useState(false);
  const [selectedSkillKeys, setSelectedSkillKeys] = useState<string[]>([]);
  const [pins, setPins] = useState<string[]>([]);
  const [newPin, setNewPin] = useState('');

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const profile = await apiRequest<TechnicianProfileDto>('/technicians/me');
      setSelectedSkillKeys(profile.skills.map((s) => s.skillKey));
      setPins(profile.servicePincodes);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to load skills & areas');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const saveSkills = async () => {
    const payloadSkills = ALL_TRADES.filter((t) => selectedSkillKeys.includes(t.skillKey));
    if (payloadSkills.length === 0) {
      toast.error('Select at least one trade capability');
      return;
    }
    setSavingSkills(true);
    try {
      await apiRequest<TechnicianProfileDto>('/technicians/me/skills', {
        method: 'PUT',
        body: JSON.stringify({ skills: payloadSkills }),
      });
      toast.success('Trade skills saved');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to save skills');
    } finally {
      setSavingSkills(false);
    }
  };

  const persistPins = async (nextPins: string[]) => {
    if (nextPins.length === 0) {
      toast.error('Keep at least one active 6-digit PIN code');
      return;
    }
    setSavingPins(true);
    try {
      const updated = await apiRequest<TechnicianProfileDto>('/technicians/me/service-areas', {
        method: 'PUT',
        body: JSON.stringify({ pincodes: nextPins }),
      });
      setPins(updated.servicePincodes);
      toast.success('Service area PINs updated');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update PIN coverage');
    } finally {
      setSavingPins(false);
    }
  };

  const addPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[1-9]\d{5}$/.test(newPin)) {
      toast.error('Enter a valid 6-digit Indian PIN code');
      return;
    }
    const next = pins.includes(newPin) ? pins : [...pins, newPin];
    setNewPin('');
    await persistPins(next);
  };

  return (
    <WorkspaceShell
      title="Skills & PIN coverage areas"
      subtitle="Only verified trades and serviceable 6-digit PINs receive quote leads"
      requiredRoles={['TECHNICIAN']}
      navGroups={TECHNICIAN_NAV_GROUPS}
    >
      {loading ? (
        <SkeletonSplitPane />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
            <h2 className="text-sm font-medium text-[var(--text-primary)]">Trade capabilities</h2>
            <div className="mt-4 space-y-3">
              {ALL_TRADES.map((trade) => {
                const checked = selectedSkillKeys.includes(trade.skillKey);
                return (
                  <div key={trade.skillKey} className="flex items-center gap-3">
                    <Checkbox
                      id={`trade-${trade.skillKey}`}
                      checked={checked}
                      onCheckedChange={(val) =>
                        setSelectedSkillKeys((prev) =>
                          val === true
                            ? [...prev, trade.skillKey]
                            : prev.filter((item) => item !== trade.skillKey),
                        )
                      }
                    />
                    <Label htmlFor={`trade-${trade.skillKey}`}>{trade.skillName}</Label>
                  </div>
                );
              })}
            </div>
            <Button
              type="button"
              size="sm"
              className="mt-6"
              disabled={savingSkills}
              onClick={() => void saveSkills()}
            >
              {savingSkills ? 'Saving skills...' : 'Save skills'}
            </Button>
          </section>

          <section className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
            <h2 className="text-sm font-medium text-[var(--text-primary)]">
              Active 6-digit PIN service areas
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Bengaluru & pilot metro service clusters
            </p>

            <form onSubmit={(e) => void addPin(e)} className="mt-4 flex gap-2">
              <Input
                value={newPin}
                inputMode="numeric"
                maxLength={6}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="560034"
                className="font-mono tabular-nums"
              />
              <Button type="submit" size="sm" disabled={savingPins || newPin.length !== 6}>
                Add PIN
              </Button>
            </form>

            <div className="mt-4 flex flex-wrap gap-2">
              {pins.map((pin) => (
                <span
                  key={pin}
                  className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono text-xs tabular-nums"
                >
                  {pin}
                  <button
                    type="button"
                    aria-label={`Remove ${pin}`}
                    disabled={savingPins}
                    onClick={() => void persistPins(pins.filter((p) => p !== pin))}
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3 w-3" strokeWidth={1.5} />
                  </button>
                </span>
              ))}
            </div>
          </section>
        </div>
      )}
    </WorkspaceShell>
  );
}
