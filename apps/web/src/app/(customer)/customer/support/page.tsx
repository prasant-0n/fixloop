'use client';

import { useState } from 'react';
import { Send } from 'lucide-react';
import { Button, Input, Label, StatusDot, Textarea } from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { CUSTOMER_NAV_GROUPS } from '@/lib/workspace-data';

const TICKETS = [
  {
    id: 'SUP-301',
    subject: 'Warranty coverage check on spare capacitor CO-104',
    bookingCode: 'BKG-8814',
    status: 'OPEN' as const,
    updatedIst: '14:52 IST',
    messages: [
      {
        author: 'You',
        timeIst: '14:50 IST',
        body: 'Does the 30-day workmanship warranty apply to the replacement capacitor added via CO-104?',
      },
      {
        author: 'Support agent (Priya S.)',
        timeIst: '14:52 IST',
        body: 'Yes. Workmanship is covered for 30 days on the approved capacitor installation. Manufacturer warranty card is attached in your invoice ledger.',
      },
    ],
  },
];

export default function CustomerSupportPage() {
  const [selectedId, setSelectedId] = useState(TICKETS[0]!.id);
  const [reply, setReply] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [messages, setMessages] = useState(TICKETS[0]!.messages);

  const selected = TICKETS.find((t) => t.id === selectedId) ?? TICKETS[0]!;

  const sendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reply.trim()) return;
    setMessages((prev) => [
      ...prev,
      { author: 'You', timeIst: 'Just now (IST)', body: reply.trim() },
    ]);
    setReply('');
    toast.success('Reply delivered to FixLoop support desk');
  };

  return (
    <WorkspaceShell
      title="Disputes & support"
      subtitle="Public ticket conversations and booking escalation threads"
      requiredRoles={['CUSTOMER']}
      navGroups={CUSTOMER_NAV_GROUPS}
    >
      <div className="grid overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] lg:grid-cols-12">
        <aside className="border-b border-[var(--border-hairline)] lg:col-span-4 lg:border-b-0 lg:border-r">
          <div className="border-b border-[var(--border-hairline)] p-4">
            <p className="text-xs font-medium text-[var(--text-primary)]">Your support threads</p>
            <div className="mt-2 flex gap-2">
              <Input
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder="Quick new ticket subject..."
                className="h-8 text-xs"
              />
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  if (!newSubject.trim()) return;
                  toast.success(`Ticket created: ${newSubject.trim()}`);
                  setNewSubject('');
                }}
              >
                Open
              </Button>
            </div>
          </div>

          <div className="divide-y divide-[var(--border-hairline)]">
            {TICKETS.map((ticket) => (
              <button
                key={ticket.id}
                type="button"
                onClick={() => setSelectedId(ticket.id)}
                className={`w-full px-4 py-3.5 text-left transition-colors ${
                  ticket.id === selected.id
                    ? 'bg-[var(--accent-subtle)]/70'
                    : 'hover:bg-[var(--bg-subtle)]/40'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[11px] text-[var(--text-muted)]">
                  <span>
                    {ticket.id} · {ticket.bookingCode}
                  </span>
                  <span>{ticket.updatedIst}</span>
                </div>
                <p className="mt-1 text-xs font-medium text-[var(--text-primary)]">
                  {ticket.subject}
                </p>
                <div className="mt-1.5">
                  <StatusDot tone="positive">Active thread</StatusDot>
                </div>
              </button>
            ))}
          </div>
        </aside>

        <section className="flex flex-col justify-between lg:col-span-8">
          <div className="border-b border-[var(--border-hairline)] px-6 py-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium text-[var(--text-primary)]">{selected.subject}</h2>
              <span className="font-mono text-xs text-[var(--text-muted)]">{selected.id}</span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Internal staff moderation notes are strictly filtered out of customer ticket views.
            </p>
          </div>

          <div className="flex-1 space-y-4 p-6">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-4"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-primary)]">{msg.author}</span>
                  <span className="font-mono tabular-nums text-[var(--text-muted)]">
                    {msg.timeIst}
                  </span>
                </div>
                <p className="mt-1.5 text-[13px] leading-5 text-[var(--text-secondary)]">
                  {msg.body}
                </p>
              </div>
            ))}
          </div>

          <form
            onSubmit={sendReply}
            className="border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/50 p-4"
          >
            <Label htmlFor="cust-reply" className="sr-only">
              Reply to support
            </Label>
            <Textarea
              id="cust-reply"
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder="Write a reply..."
              className="min-h-[72px]"
            />
            <div className="mt-2.5 flex justify-end">
              <Button type="submit" size="sm" disabled={!reply.trim()}>
                <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
                Send message
              </Button>
            </div>
          </form>
        </section>
      </div>
    </WorkspaceShell>
  );
}
