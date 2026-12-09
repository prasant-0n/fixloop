'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import type { InvitationPreviewDto, OrganizationDto } from '@fixloop/contracts';
import { Building2, ShieldCheck } from 'lucide-react';
import { Alert, Button, Skeleton, StatusDot } from '@fixloop/ui';
import { toast } from 'sonner';
import { AuthSplitLayout } from '@/components/auth-split-layout';
import { ApiClientError, apiRequest, refreshSessionIfPossible } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

export default function AcceptInvitationPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const { user } = useAuthStore();

  const rawToken = decodeURIComponent(params.token ?? '');
  const [preview, setPreview] = useState<InvitationPreviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [acceptedOrg, setAcceptedOrg] = useState<OrganizationDto | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (!useAuthStore.getState().accessToken) {
          await refreshSessionIfPossible();
        }
        const data = await apiRequest<InvitationPreviewDto>(
          `/organizations/invitations/preview/${encodeURIComponent(rawToken)}`,
          { skipAuthRefresh: true },
        );
        if (active) setPreview(data);
      } catch (err) {
        if (active) {
          setError(
            err instanceof ApiClientError ? err.message : 'Invitation link could not be verified.',
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    if (rawToken) void load();
    else {
      setLoading(false);
      setError('Missing invitation token.');
    }
    return () => {
      active = false;
    };
  }, [rawToken]);

  const onAccept = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const org = await apiRequest<OrganizationDto>('/organizations/invitations/accept', {
        method: 'POST',
        body: JSON.stringify({ token: rawToken }),
      });
      await refreshSessionIfPossible();
      setAcceptedOrg(org);
      toast.success('Organization invitation accepted');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to accept invitation');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout
      title={preview ? `Join ${preview.organizationName}` : 'Organization staff invitation'}
      subtitle="Single-use staff invitation for verified workshop onboarding."
    >
      <div className="space-y-5">
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-28 w-full rounded-[8px]" />
            <Skeleton className="h-10 w-full rounded-[8px]" />
          </div>
        ) : error && !preview ? (
          <Alert tone="danger">{error}</Alert>
        ) : preview ? (
          <>
            <div className="divide-y divide-[var(--border-hairline)] rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs">
              <div className="flex items-center justify-between px-4 py-3">
                <span className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
                  <Building2 className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                  Organization
                </span>
                <span className="font-medium text-[var(--text-primary)]">
                  {preview.organizationName} ({preview.organizationCode})
                </span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-[var(--text-secondary)]">Invited email</span>
                <span className="font-mono text-[var(--text-primary)]">{preview.emailMasked}</span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-[var(--text-secondary)]">Assigned role</span>
                <StatusDot tone="accent">{preview.memberRole}</StatusDot>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-[var(--text-secondary)]">Invitation status</span>
                <StatusDot
                  tone={
                    preview.status === 'PENDING'
                      ? 'warning'
                      : preview.status === 'ACCEPTED'
                        ? 'positive'
                        : 'danger'
                  }
                >
                  {preview.status}
                </StatusDot>
              </div>
            </div>

            {error && <Alert tone="danger">{error}</Alert>}

            {acceptedOrg ? (
              <div className="space-y-4">
                <Alert tone="positive">
                  Membership bound to {acceptedOrg.legalName}. Complete KYC upload in your
                  Technician workbench to begin quoting.
                </Alert>
                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  onClick={() =>
                    router.push(
                      preview.memberRole === 'MANAGER' ? '/provider' : '/technician/verification',
                    )
                  }
                >
                  Open workbench
                </Button>
              </div>
            ) : preview.status !== 'PENDING' ? (
              <Alert tone="warning">
                This invitation is {preview.status.toLowerCase()} and cannot be redeemed again.
              </Alert>
            ) : !user ? (
              <div className="space-y-3">
                <Alert tone="neutral">
                  Sign in with the invited account email ({preview.emailMasked}) or create your
                  account first to accept this invitation.
                </Alert>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Button asChild variant="outline" size="md" className="w-full">
                    <Link href="/register?role=technician">Create account</Link>
                  </Button>
                  <Button asChild size="md" className="w-full">
                    <Link href="/login">Sign in to accept</Link>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
                  <ShieldCheck
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]"
                    strokeWidth={1.5}
                  />
                  <span>
                    Signed in as <span className="font-mono">{user.email}</span>. Accepting scopes
                    org dispatch to {preview.organizationName} while keeping residential customer
                    addresses masked until confirmed.
                  </span>
                </div>
                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  disabled={submitting}
                  onClick={() => void onAccept()}
                >
                  {submitting ? 'Binding membership' : 'Accept organization invitation'}
                </Button>
              </div>
            )}
          </>
        ) : null}

        <div className="border-t border-[var(--border-hairline)] pt-4 text-xs text-[var(--text-muted)]">
          Need another account?{' '}
          <Link href="/login" className="font-medium text-[var(--accent-primary)] hover:underline">
            Sign in with a different email
          </Link>
        </div>
      </div>
    </AuthSplitLayout>
  );
}
