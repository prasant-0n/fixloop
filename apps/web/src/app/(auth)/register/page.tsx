'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  RegisterRequestSchema,
  type RegisterRequest,
  type SelfRegisterRole,
} from '@fixloop/contracts';
import { Alert, Button, Checkbox, Input, Label } from '@fixloop/ui';
import { Building2, Check, Eye, EyeOff, User, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { AuthSplitLayout } from '@/components/auth-split-layout';
import { ApiClientError, apiRequest } from '@/lib/api-client';

type RegisterFormValues = z.input<typeof RegisterRequestSchema>;

const ROLE_OPTIONS: ReadonlyArray<{
  value: SelfRegisterRole;
  label: string;
  hint: string;
  icon: typeof User;
}> = [
  {
    value: 'CUSTOMER',
    label: 'Customer',
    hint: 'Create repair requests, compare quotes, and manage bookings',
    icon: User,
  },
  {
    value: 'TECHNICIAN',
    label: 'Independent technician',
    hint: 'Submit binding estimates on local faults and log OTP-verified visits',
    icon: Wrench,
  },
  {
    value: 'PROVIDER_MANAGER',
    label: 'Service provider business',
    hint: 'Onboard staff, configure PIN coverage, and dispatch bookings',
    icon: Building2,
  },
];

function resolveInitialRole(param: string | null): SelfRegisterRole {
  const upper = param?.toUpperCase();
  if (upper === 'TECHNICIAN') return 'TECHNICIAN';
  if (upper === 'PROVIDER' || upper === 'PROVIDER_MANAGER') return 'PROVIDER_MANAGER';
  return 'CUSTOMER';
}

function RegisterFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [serverError, setServerError] = useState<string | null>(null);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues, unknown, RegisterRequest>({
    resolver: zodResolver(RegisterRequestSchema),
    defaultValues: {
      role: resolveInitialRole(searchParams.get('role')),
      acceptedPrivacyNotice: undefined,
      acceptedTerms: undefined,
    },
  });

  const selectedRole = watch('role');
  const passwordValue = watch('password') ?? '';
  const passwordRules = [
    { label: '10+ characters', ok: passwordValue.length >= 10 },
    { label: 'Uppercase', ok: /[A-Z]/.test(passwordValue) },
    { label: 'Lowercase', ok: /[a-z]/.test(passwordValue) },
    { label: 'Number', ok: /[0-9]/.test(passwordValue) },
  ];

  const onSubmit = async (values: RegisterRequest) => {
    setServerError(null);
    try {
      await apiRequest('/auth/register', {
        method: 'POST',
        body: JSON.stringify(values),
        skipAuthRefresh: true,
      });
      toast.success('Account created — verify your email');
      setRegisteredEmail(values.email);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to complete registration. Try again.');
      }
    }
  };

  if (registeredEmail) {
    return (
      <AuthSplitLayout title="Check your inbox">
        <div className="space-y-4">
          <Alert tone="positive">
            We sent a single-use verification link to <strong>{registeredEmail}</strong>. Verify
            your email before signing in.
          </Alert>
          <div className="flex flex-col gap-3">
            <Button type="button" size="lg" onClick={() => router.push('/verify-email')}>
              Enter verification token
            </Button>
            <Link
              href="/login"
              className="text-center text-sm font-medium text-[var(--accent-primary)] hover:underline"
            >
              Return to sign in
            </Link>
          </div>
        </div>
      </AuthSplitLayout>
    );
  }

  return (
    <AuthSplitLayout
      title="Create your FixLoop account"
      subtitle={
        <>
          Already registered?{' '}
          <Link href="/login" className="font-medium text-[var(--accent-primary)] hover:underline">
            Sign in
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
        <fieldset>
          <legend className="text-[13px] font-medium text-[var(--text-primary)]">
            Account role
          </legend>
          <div className="mt-2 divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {ROLE_OPTIONS.map((option) => {
              const Icon = option.icon;
              const active = selectedRole === option.value;
              return (
                <label
                  key={option.value}
                  className={`flex cursor-pointer items-start gap-3 px-3.5 py-3 transition-colors duration-150 ${
                    active ? 'bg-[var(--accent-subtle)]' : 'hover:bg-[var(--bg-subtle)]/50'
                  }`}
                >
                  <input
                    type="radio"
                    value={option.value}
                    {...register('role')}
                    className="sr-only"
                  />
                  <Icon
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
                    }`}
                    strokeWidth={1.5}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[var(--text-primary)]">
                        {option.label}
                      </span>
                      {active && (
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">{option.hint}</div>
                  </div>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="fullName">Full name</Label>
            <Input
              id="fullName"
              type="text"
              autoComplete="name"
              placeholder="Aarav Mehta"
              {...register('fullName')}
            />
            {errors.fullName && (
              <p className="text-xs text-[var(--status-danger)]">{errors.fullName.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="phone">Mobile (+91, optional)</Label>
            <Input
              id="phone"
              type="tel"
              placeholder="9876543210"
              autoComplete="tel"
              className="font-mono tabular-nums"
              {...register('phone', {
                setValueAs: (v: string) => (v.trim() === '' ? undefined : v.trim()),
              })}
            />
            {errors.phone && (
              <p className="text-xs text-[var(--status-danger)]">{errors.phone.message}</p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="email">Email address</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="aarav.mehta@example.in"
            {...register('email')}
          />
          {errors.email && (
            <p className="text-xs text-[var(--status-danger)]">{errors.email.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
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
          <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
            {passwordRules.map((rule) => (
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
          {errors.password && (
            <p className="text-xs text-[var(--status-danger)]">{errors.password.message}</p>
          )}
        </div>

        <div className="space-y-2.5 pt-1">
          <div className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
            <Controller
              name="acceptedPrivacyNotice"
              control={control}
              render={({ field }) => (
                <Checkbox
                  id="acceptedPrivacyNotice"
                  checked={field.value === true}
                  onCheckedChange={(checked) => field.onChange(checked === true)}
                  className="mt-0.5"
                />
              )}
            />
            <Label
              htmlFor="acceptedPrivacyNotice"
              className="text-xs font-normal leading-4 text-[var(--text-secondary)]"
            >
              I acknowledge the{' '}
              <Link href="/privacy" className="font-medium text-[var(--accent-primary)] underline">
                Privacy notice
              </Link>
            </Label>
          </div>
          {errors.acceptedPrivacyNotice && (
            <p className="text-xs text-[var(--status-danger)]">
              {errors.acceptedPrivacyNotice.message}
            </p>
          )}

          <div className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
            <Controller
              name="acceptedTerms"
              control={control}
              render={({ field }) => (
                <Checkbox
                  id="acceptedTerms"
                  checked={field.value === true}
                  onCheckedChange={(checked) => field.onChange(checked === true)}
                  className="mt-0.5"
                />
              )}
            />
            <Label
              htmlFor="acceptedTerms"
              className="text-xs font-normal leading-4 text-[var(--text-secondary)]"
            >
              I accept the{' '}
              <Link href="/terms" className="font-medium text-[var(--accent-primary)] underline">
                Terms and non-emergency disclaimer
              </Link>
            </Label>
          </div>
          {errors.acceptedTerms && (
            <p className="text-xs text-[var(--status-danger)]">{errors.acceptedTerms.message}</p>
          )}
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Creating account' : 'Create account'}
        </Button>
      </form>
    </AuthSplitLayout>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-[var(--text-muted)]">Loading...</div>}>
      <RegisterFormInner />
    </Suspense>
  );
}
