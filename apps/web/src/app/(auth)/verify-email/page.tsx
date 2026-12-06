'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Alert, Button, Input, Label, Skeleton } from '@fixloop/ui';
import { AuthSplitLayout } from '@/components/auth-split-layout';
import { ApiClientError, apiRequest } from '@/lib/api-client';

function VerifyEmailInner() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get('token') ?? '';
  const [token, setToken] = useState(initialToken);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState<string | null>(null);

  const submitVerification = async (value: string) => {
    setStatus('loading');
    setMessage(null);
    try {
      await apiRequest('/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token: value }),
        skipAuthRefresh: true,
      });
      setStatus('success');
      setMessage('Email address verified. You may now sign in.');
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof ApiClientError ? err.message : 'Verification failed.');
    }
  };

  useEffect(() => {
    if (initialToken) {
      void submitVerification(initialToken);
    }
  }, [initialToken]);

  return (
    <AuthSplitLayout
      title="Verify email address"
      subtitle="Single-use token verification activates your FixLoop account."
    >
      <div className="space-y-4">
        {message && <Alert tone={status === 'success' ? 'positive' : 'danger'}>{message}</Alert>}

        {status === 'loading' ? (
          <div className="space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        ) : (
          status !== 'success' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitVerification(token);
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="token">Verification token</Label>
                <Input
                  id="token"
                  type="text"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="font-mono text-xs"
                  placeholder="Paste email verification token"
                  required
                />
              </div>
              <Button type="submit" size="lg" className="w-full">
                Verify email
              </Button>
            </form>
          )
        )}

        <div className="border-t border-[var(--border-hairline)] pt-4">
          <Link
            href="/login"
            className="text-sm font-medium text-[var(--accent-primary)] hover:underline"
          >
            Proceed to sign in
          </Link>
        </div>
      </div>
    </AuthSplitLayout>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md space-y-3 p-8">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-40 w-full" />
        </div>
      }
    >
      <VerifyEmailInner />
    </Suspense>
  );
}
