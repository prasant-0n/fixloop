'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { Button, Checkbox, Input, Label } from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { TECHNICIAN_NAV_GROUPS } from '@/lib/workspace-data';

const ALL_TRADES = [
  'AC and HVAC Repair',
  'Home Electrical',
  'Plumbing',
  'Home Appliance Repair',
] as const;

export default function TechnicianSkillsPage() {
  const [selectedTrades, setSelectedTrades] = useState<string[]>([
    'AC and HVAC Repair',
    'Home Electrical',
  ]);
  const [pins, setPins] = useState<string[]>(['560034', '560038', '560102']);
  const [newPin, setNewPin] = useState('');

  const addPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(newPin)) return;
    if (!pins.includes(newPin)) {
      setPins((prev) => [...prev, newPin]);
    }
    setNewPin('');
  };

  return (
    <WorkspaceShell
      title="Skills & PIN coverage areas"
      subtitle="Only verified trades and serviceable 6-digit PINs receive quote leads"
      requiredRoles={['TECHNICIAN']}
      navGroups={TECHNICIAN_NAV_GROUPS}
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <h2 className="text-sm font-medium text-[var(--text-primary)]">Trade capabilities</h2>
          <div className="mt-4 space-y-3">
            {ALL_TRADES.map((trade) => {
              const checked = selectedTrades.includes(trade);
              return (
                <div key={trade} className="flex items-center gap-3">
                  <Checkbox
                    id={`trade-${trade}`}
                    checked={checked}
                    onCheckedChange={(val) =>
                      setSelectedTrades((prev) =>
                        val === true ? [...prev, trade] : prev.filter((item) => item !== trade),
                      )
                    }
                  />
                  <Label htmlFor={`trade-${trade}`}>{trade}</Label>
                </div>
              );
            })}
          </div>
          <Button
            type="button"
            size="sm"
            className="mt-6"
            onClick={() => toast.success('Trade skills saved')}
          >
            Save skills
          </Button>
        </section>

        <section className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <h2 className="text-sm font-medium text-[var(--text-primary)]">
            Active 6-digit PIN service areas
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Bengaluru South & East service clusters
          </p>

          <form onSubmit={addPin} className="mt-4 flex gap-2">
            <Input
              value={newPin}
              inputMode="numeric"
              maxLength={6}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="560095"
              className="font-mono tabular-nums"
            />
            <Button type="submit" size="sm" disabled={newPin.length !== 6}>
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
                  onClick={() => setPins((prev) => prev.filter((p) => p !== pin))}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3 w-3" strokeWidth={1.5} />
                </button>
              </span>
            ))}
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
}
