'use client';

import { useState } from 'react';
import { Send } from 'lucide-react';
import { Button, StatusDot, Textarea } from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { TECHNICIAN_NAV_GROUPS } from '@/lib/workspace-data';

export default function TechnicianSupportPage() {
  const [reply, setReply] = useState('');
  const [messages, setMessages] = useState([
    {
      author: 'Karthik R.',
      timeIst: '14:46 IST',
      body: 'CO-104 uploaded with meter photo — awaiting customer sign-off before replacing capacitor.',
    },
    {
      author: 'Ops Support',
      timeIst: '14:47 IST',
      body: 'Logged. Remain within the customer premises window and wait for customer approval.',
    },
  ]);

  return (
    <WorkspaceShell
      title="Technician support"
      subtitle="Field assistance and verification escalation threads"
      requiredRoles={['TECHNICIAN']}
      navGroups={TECHNICIAN_NAV_GROUPS}
    >
      <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-6 py-4">
          <div>
            <h2 className="text-sm font-medium text-[var(--text-primary)]">
              SUP-312 · On-site change order verification (BKG-8814)
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Confidential ops notes are excluded from external threads.
            </p>
          </div>
          <StatusDot tone="positive">Active</StatusDot>
        </div>

        <div className="space-y-3 p-6">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-4 text-xs"
            >
              <div className="flex justify-between">
                <span className="font-medium text-[var(--text-primary)]">{m.author}</span>
                <span className="font-mono text-[var(--text-muted)]">{m.timeIst}</span>
              </div>
              <p className="mt-1.5 text-[13px] text-[var(--text-secondary)]">{m.body}</p>
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!reply.trim()) return;
            setMessages((prev) => [
              ...prev,
              { author: 'Karthik R.', timeIst: 'Just now (IST)', body: reply.trim() },
            ]);
            setReply('');
            toast.success('Support message sent');
          }}
          className="border-t border-[var(--border-hairline)] p-4"
        >
          <Textarea
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder="Write a field update..."
          />
          <div className="mt-2.5 flex justify-end">
            <Button type="submit" size="sm" disabled={!reply.trim()}>
              <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
              Send message
            </Button>
          </div>
        </form>
      </div>
    </WorkspaceShell>
  );
}
