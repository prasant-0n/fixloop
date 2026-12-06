'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  LoginRequestSchema,
  type AuthTokenPayloadData,
  type LoginRequest,
} from '@fixloop/contracts';
import { Alert, Button, Input, Label } from '@fixloop/ui';
import { Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { AuthSplitLayout } from '@/components/auth-split-layout';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { getHomePathForRoles, useAuthStore } from '@/stores/auth-store';

export default function LoginPage() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginRequest>({
    resolver: zodResolver(LoginRequestSchema),
  });

  const onSubmit = async (values: LoginRequest) => {
    setServerError(null);
    try {
      const data = await apiRequest<AuthTokenPayloadData>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
        skipAuthRefresh: true,
      });
      setSession(data.accessToken, data.user);
      toast.success('Signed in');
      if (data.user.phone && !data.user.phoneVerified) {
        router.push('/verify-phone');
        return;
      }
      router.push(getHomePathForRoles(data.user.roles));
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to sign in. Try again.');
      }
    }
  };

  return (
    <AuthSplitLayout
      title="Sign in to FixLoop"
      subtitle={
        <>
          New to FixLoop?{' '}
          <Link
            href="/register"
            className="font-medium text-[var(--accent-primary)] hover:underline"
          >
            Create an account
          </Link>
        </>
      }
    >
      {serverError && (
        <Alert tone="danger" className="mb-5">
          {serverError}
        </Alert>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="email">Email address</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="ananya.nair@example.in"
            {...register('email')}
          />
          {errors.email && (
            <p className="text-xs text-[var(--status-danger)]">{errors.email.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
            >
              Forgot password
            </Link>
          </div>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              className="pr-10"
              {...register('password')}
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
          {errors.password && (
            <p className="text-xs text-[var(--status-danger)]">{errors.password.message}</p>
          )}
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in' : 'Sign in'}
        </Button>
      </form>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-4 text-xs text-[var(--text-muted)]">
        <span>Need to confirm your email?</span>
        <Link
          href="/verify-email"
          className="font-medium text-[var(--accent-primary)] hover:underline"
        >
          Verify email token
        </Link>
      </div>
    </AuthSplitLayout>
  );
}
