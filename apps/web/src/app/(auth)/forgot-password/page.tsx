'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ForgotPasswordRequestSchema } from '@fixloop/contracts';
import { Alert, Button, Input, Label } from '@fixloop/ui';
import type { z } from 'zod';
import { AuthSplitLayout } from '@/components/auth-split-layout';
import { ApiClientError, apiRequest } from '@/lib/api-client';

type ForgotValues = z.infer<typeof ForgotPasswordRequestSchema>;

export default function ForgotPasswordPage() {
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({
    resolver: zodResolver(ForgotPasswordRequestSchema),
  });

  const onSubmit = async (values: ForgotValues) => {
    setServerError(null);
    try {
      await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify(values),
        skipAuthRefresh: true,
      });
      setSubmitted(true);
    } catch (err) {
      setServerError(
        err instanceof ApiClientError ? err.message : 'Unable to send reset instructions.',
      );
    }
  };

  return (
    <AuthSplitLayout
      title="Reset your password"
      subtitle="Enter the email registered with your FixLoop account."
    >
      <div className="space-y-4">
        {serverError && <Alert tone="danger">{serverError}</Alert>}
        {submitted ? (
          <Alert tone="positive">
            If an account matches that email address, a single-use password reset link has been
            dispatched.
          </Alert>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                type="email"
                placeholder="ananya.nair@example.in"
                {...register('email')}
              />
              {errors.email && (
                <p className="text-xs text-[var(--status-danger)]">{errors.email.message}</p>
              )}
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Sending instructions' : 'Send reset instructions'}
            </Button>
          </form>
        )}
        <div className="border-t border-[var(--border-hairline)] pt-4">
          <Link
            href="/login"
            className="text-sm font-medium text-[var(--accent-primary)] hover:underline"
          >
            Back to sign in
          </Link>
        </div>
      </div>
    </AuthSplitLayout>
  );
}
