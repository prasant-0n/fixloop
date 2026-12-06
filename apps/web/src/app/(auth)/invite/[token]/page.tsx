'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Building2, ShieldCheck } from 'lucide-react';
import { Alert, Button, Input, Label, StatusDot } from '@fixloop/ui';
import { toast } from 'sonner';
import { AuthSplitLayout } from '@/components/auth-split-layout';

export default function AcceptInvitationPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [accepted, setAccepted] = useState(false);

  const token = params.token ?? 'INV-DEMO-01';

  const onAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    await new Promise((resolve) => setTimeout(resolve, 450));
    setSubmitting(false);
    setAccepted(true);
    toast.success('Organization invitation accepted');
  };

  return (
    <AuthSplitLayout
      title="Join CoolCare Workshop on FixLoop"
      subtitle="Single-use staff invitation for verified technician onboarding."
    >
      <div className="space-y-5">
        <div className="divide-y divide-[var(--border-hairline)] rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs">
          <div className="flex items-center justify-between px-4 py-3">
            <span className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
              <Building2 className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
              Organization
            </span>
            <span className="font-medium text-[var(--text-primary)]">
              CoolCare Workshop (ORG-104)
            </span>
          </div>
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-[var(--text-secondary)]">Assigned role</span>
            <StatusDot tone="accent">Technician (Org-scoped)</StatusDot>
          </div>
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-[var(--text-secondary)]">Invitation token</span>
            <span className="font-mono tabular-nums text-[var(--text-primary)]">{token}</span>
          </div>
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-[var(--text-secondary)]">Expires</span>
            <span className="font-mono tabular-nums text-[var(--text-muted)]">
              24h from dispatch (IST)
            </span>
          </div>
        </div>

        {accepted ? (
          <div className="space-y-4">
            <Alert tone="positive">
              Invitation accepted. Sign in to complete KYC document submission in your Technician
              workbench.
            </Alert>
            <Button
              type="button"
              size="lg"
              className="w-full"
              onClick={() => router.push('/technician')}
            >
              Open technician workbench
            </Button>
          </div>
        ) : (
          <form onSubmit={onAccept} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="invite-name">Full legal name</Label>
              <Input
                id="invite-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Suresh M."
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-phone">Mobile number (+91)</Label>
              <Input
                id="invite-phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="9876543210"
                className="font-mono tabular-nums"
                required
              />
            </div>
            <div className="flex items-start gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]"
                strokeWidth={1.5}
              />
              <span>
                Joining this organization scopes your assigned bookings to CoolCare Workshop without
                exposing your personal street address.
              </span>
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={submitting}>
              {submitting ? 'Binding membership' : 'Accept organization invitation'}
            </Button>
          </form>
        )}

        <div className="border-t border-[var(--border-hairline)] pt-4 text-xs text-[var(--text-muted)]">
          Already linked an account?{' '}
          <Link href="/login" className="font-medium text-[var(--accent-primary)] hover:underline">
            Sign in instead
          </Link>
        </div>
      </div>
    </AuthSplitLayout>
  );
}
