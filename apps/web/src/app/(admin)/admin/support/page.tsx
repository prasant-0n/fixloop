'use client';

import { useState } from 'react';
import { Send, Shield } from 'lucide-react';
import { Button, StatusDot, Textarea } from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ADMIN_NAV_GROUPS } from '@/lib/workspace-data';

interface ThreadEntry {
  id: string;
  author: string;
  timeIst: string;
  visibility: 'PUBLIC' | 'INTERNAL_NOTE';
  body: string;
}

const INITIAL_THREADS = [
  {
    id: 'DSP-408',
    title: 'Dispute: Capacitor replacement pricing check (BKG-8814)',
    actor: 'Ananya Nair (Customer) vs CoolCare Workshop',
    status: 'UNDER_REVIEW' as const,
  },
  {
    id: 'SUP-301',
    title: 'Ticket: Warranty scope on CO-104 spare part',
    actor: 'Ananya Nair (Customer)',
    status: 'OPEN' as const,
  },
];

const INITIAL_MESSAGES: ThreadEntry[] = [
  {
    id: 'm1',
    author: 'Ananya Nair (Customer)',
    timeIst: '14:50 IST',
    visibility: 'PUBLIC',
    body: 'Does the 30-day workmanship warranty apply to the replacement capacitor added via CO-104?',
  },
  {
    id: 'm2',
    author: 'Ops Moderator (Arjun K.)',
    timeIst: '14:51 IST',
    visibility: 'INTERNAL_NOTE',
    body: 'Verified multimeter diagnostic upload in var/uploads/before_cap_test.jpg matches 35uF capacitor rating. No invoice tampering found.',
  },
  {
    id: 'm3',
    author: 'Priya S. (Support)',
    timeIst: '14:52 IST',
    visibility: 'PUBLIC',
    body: 'Yes. Workmanship is covered for 30 days on the approved capacitor installation.',
  },
];

export default function AdminSupportDeskPage() {
  const [selectedId, setSelectedId] = useState(INITIAL_THREADS[0]!.id);
  const [mode, setMode] = useState<'PUBLIC' | 'INTERNAL_NOTE'>('INTERNAL_NOTE');
  const [draft, setDraft] = useState('');
  const [entries, setEntries] = useState(INITIAL_MESSAGES);

  const selected = INITIAL_THREADS.find((t) => t.id === selectedId) ?? INITIAL_THREADS[0]!;

  const postMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setEntries((prev) => [
      ...prev,
      {
        id: `m-${Date.now()}`,
        author: mode === 'INTERNAL_NOTE' ? 'Arjun K. (Internal Staff)' : 'Arjun K. (Support)',
        timeIst: 'Just now (IST)',
        visibility: mode,
        body: draft.trim(),
      },
    ]);
    setDraft('');
    toast.success(
      mode === 'INTERNAL_NOTE'
        ? 'Internal staff note recorded (hidden from customer/provider)'
        : 'Public reply sent',
    );
  };

  return (
    <WorkspaceShell
      title="Disputes & support desk"
      subtitle="Unified moderation queue separating public replies from confidential internal staff notes"
      requiredRoles={['ADMIN', 'SUPER_ADMIN', 'MODERATOR', 'SUPPORT_AGENT']}
      navGroups={ADMIN_NAV_GROUPS}
    >
      <div className="grid overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] lg:grid-cols-12">
        <aside className="divide-y divide-[var(--border-hairline)] border-b border-[var(--border-hairline)] lg:col-span-4 lg:border-b-0 lg:border-r">
          {INITIAL_THREADS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className={`w-full px-4 py-4 text-left transition-colors ${
                item.id === selected.id
                  ? 'bg-[var(--accent-subtle)]/70'
                  : 'hover:bg-[var(--bg-subtle)]/40'
              }`}
            >
              <div className="flex items-center justify-between font-mono text-xs text-[var(--text-muted)]">
                <span>{item.id}</span>
                <StatusDot tone={item.status === 'UNDER_REVIEW' ? 'warning' : 'positive'}>
                  {item.status === 'UNDER_REVIEW' ? 'Reviewing' : 'Open'}
                </StatusDot>
              </div>
              <p className="mt-1.5 text-sm font-medium text-[var(--text-primary)]">{item.title}</p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{item.actor}</p>
            </button>
          ))}
        </aside>

        <section className="flex flex-col justify-between lg:col-span-8">
          <div className="border-b border-[var(--border-hairline)] px-6 py-4">
            <h2 className="text-sm font-medium text-[var(--text-primary)]">
              {selected.id} · {selected.title}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{selected.actor}</p>
          </div>

          <div className="flex-1 space-y-3 p-6">
            {entries.map((entry) => {
              const isInternal = entry.visibility === 'INTERNAL_NOTE';
              return (
                <div
                  key={entry.id}
                  className={`rounded-[8px] border p-4 text-xs ${
                    isInternal
                      ? 'border-[var(--status-warning)]/30 bg-[var(--status-warning-bg)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                      {isInternal && (
                        <Shield
                          className="h-3.5 w-3.5 text-[var(--status-warning)]"
                          strokeWidth={1.5}
                        />
                      )}
                      {entry.author}
                      {isInternal && (
                        <span className="font-mono text-[11px] text-[var(--status-warning)]">
                          Internal only · never exposed to customer/tech
                        </span>
                      )}
                    </span>
                    <span className="font-mono text-[var(--text-muted)]">{entry.timeIst}</span>
                  </div>
                  <p className="mt-1.5 text-[13px] leading-5 text-[var(--text-primary)]">
                    {entry.body}
                  </p>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={postMessage}
            className="border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 p-4"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setMode('PUBLIC')}
                  className={`rounded-[6px] px-3 py-1 transition-colors ${
                    mode === 'PUBLIC'
                      ? 'bg-[var(--bg-subtle)] font-medium text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Public reply
                </button>
                <button
                  type="button"
                  onClick={() => setMode('INTERNAL_NOTE')}
                  className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1 transition-colors ${
                    mode === 'INTERNAL_NOTE'
                      ? 'bg-[var(--status-warning-bg)] font-medium text-[var(--status-warning)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <Shield className="h-3 w-3" strokeWidth={1.5} />
                  Internal staff note
                </button>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => toast.success(`Dispute ${selected.id} resolved with audit log`)}
              >
                Resolve dispute
              </Button>
            </div>

            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                mode === 'INTERNAL_NOTE'
                  ? 'Write confidential moderation note...'
                  : 'Write public response visible to customer & provider...'
              }
            />
            <div className="mt-2.5 flex justify-end">
              <Button type="submit" size="sm" disabled={!draft.trim()}>
                <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
                {mode === 'INTERNAL_NOTE' ? 'Save internal note' : 'Send public reply'}
              </Button>
            </div>
          </form>
        </section>
      </div>
    </WorkspaceShell>
  );
}
