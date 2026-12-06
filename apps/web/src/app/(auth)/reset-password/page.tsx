'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ResetPasswordRequestSchema } from '@fixloop/contracts';
import { Alert, Button, Input, Label, Skeleton } from '@fixloop/ui';
import { Check, Eye, EyeOff } from 'lucide-react';
import type { z } from 'zod';
import { AuthSplitLayout } from '@/components/auth-split-layout';
import { ApiClientError, apiRequest } from '@/lib/api-client';

type ResetValues = z.infer<typeof ResetPasswordRequestSchema>;

function ResetPasswordInner() {
  const searchParams = useSearchParams();
  const [serverError, setServerError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(ResetPasswordRequestSchema),
    defaultValues: { token: searchParams.get('token') ?? '' },
  });

  const passwordValue = watch('newPassword') ?? '';
  const rules = [
    { label: '10+ characters', ok: passwordValue.length >= 10 },
    { label: 'Uppercase', ok: /[A-Z]/.test(passwordValue) },
    { label: 'Lowercase', ok: /[a-z]/.test(passwordValue) },
    { label: 'Number', ok: /[0-9]/.test(passwordValue) },
  ];

  const onSubmit = async (values: ResetValues) => {
    setServerError(null);
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(values),
        skipAuthRefresh: true,
      });
      setCompleted(true);
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : 'Unable to reset password.');
    }
  };

  return (
    <AuthSplitLayout
      title="Choose a new password"
      subtitle="Completing a reset revokes all prior refresh sessions."
    >
      <div className="space-y-4">
        {serverError && <Alert tone="danger">{serverError}</Alert>}
        {completed ? (
          <Alert tone="positive">
            Your password has been updated and prior sessions were signed out.
          </Alert>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="token">Reset token</Label>
              <Input id="token" type="text" className="font-mono text-xs" {...register('token')} />
              {errors.token && (
                <p className="text-xs text-[var(--status-danger)]">{errors.token.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="newPassword">New password</Label>
              <div className="relative">
                <Input
                  id="newPassword"
                  type={showPassword ? 'text' : 'password'}
                  className="pr-10"
                  {...register('newPassword')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-[6px] p-1 text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                  ) : (
                    <Eye className="h-4 w-4" strokeWidth={1.5} />
                  )}
                </button>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
                {rules.map((rule) => (
                  <span
                    key={rule.label}
                    className={`inline-flex items-center gap-1 text-[11px] ${
                      rule.ok ? 'text-[var(--status-positive)]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <Check className="h-3 w-3" strokeWidth={2} />
                    {rule.label}
                  </span>
                ))}
              </div>
              {errors.newPassword && (
                <p className="text-xs text-[var(--status-danger)]">{errors.newPassword.message}</p>
              )}
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Updating password' : 'Reset password'}
            </Button>
          </form>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-4 text-sm">
          <Link href="/login" className="font-medium text-[var(--accent-primary)] hover:underline">
            Back to sign in
          </Link>
          <Link
            href="/forgot-password"
            className="text-xs text-[var(--text-secondary)] hover:underline"
          >
            Request a new token
          </Link>
        </div>
      </div>
    </AuthSplitLayout>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md space-y-3 p-8">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-40 w-full" />
        </div>
      }
    >
      <ResetPasswordInner />
    </Suspense>
  );
}
