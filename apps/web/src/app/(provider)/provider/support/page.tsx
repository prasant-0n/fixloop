'use client';

import { useState } from 'react';
import { Send } from 'lucide-react';
import { Button, StatusDot, Textarea } from '@fixloop/ui';
import { toast } from 'sonner';
import { WorkspaceShell } from '@/components/workspace-shell';
import { PROVIDER_NAV_GROUPS } from '@/lib/workspace-data';

export default function ProviderSupportPage() {
  const [reply, setReply] = useState('');
  const [messages, setMessages] = useState([
    {
      author: 'CoolCare Workshop',
      timeIst: '11:05 IST',
      body: 'Requesting PIN 560095 expansion for newly onboarded technician Deepak V.',
    },
    {
      author: 'Ops Support',
      timeIst: '11:20 IST',
      body: 'PIN 560095 enabled on ORG-104 offerings once technician schedule window is verified.',
    },
  ]);

  return (
    <WorkspaceShell
      title="Organization support"
      subtitle="Provider dispatch escalations and settlement inquiries"
      requiredRoles={['PROVIDER_MANAGER']}
      navGroups={PROVIDER_NAV_GROUPS}
    >
      <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-6 py-4">
          <h2 className="text-sm font-medium text-[var(--text-primary)]">
            SUP-289 · PIN 560095 cluster expansion (ORG-104)
          </h2>
          <StatusDot tone="positive">Open</StatusDot>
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
              { author: 'CoolCare Workshop', timeIst: 'Just now (IST)', body: reply.trim() },
            ]);
            setReply('');
            toast.success('Message sent');
          }}
          className="border-t border-[var(--border-hairline)] p-4"
        >
          <Textarea
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder="Write a message..."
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
