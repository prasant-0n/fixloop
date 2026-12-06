'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Alert, Button, Input, Label, OtpInput } from '@fixloop/ui';
import { toast } from 'sonner';
import { AuthSplitLayout } from '@/components/auth-split-layout';
import { ApiClientError, apiRequest, refreshSessionIfPossible } from '@/lib/api-client';
import { getHomePathForRoles, useAuthStore } from '@/stores/auth-store';

export default function VerifyPhonePage() {
  const router = useRouter();
  const { user, accessToken } = useAuthStore();
  const [phone, setPhone] = useState(user?.phone?.replace(/^\+91/, '') ?? '');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken) {
      void refreshSessionIfPossible().then((ok) => {
        if (ok) {
          const loadedPhone = useAuthStore.getState().user?.phone?.replace(/^\+91/, '');
          if (loadedPhone) setPhone(loadedPhone);
        }
      });
    }
  }, [accessToken]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((prev) => prev - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const sendOtp = async () => {
    setError(null);
    setSending(true);
    try {
      await apiRequest('/auth/verify-phone/send', {
        method: 'POST',
        body: JSON.stringify({ phone: phone.trim() }),
      });
      setOtpSent(true);
      setCooldown(30);
      toast.success('Verification OTP sent');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to send OTP.');
    } finally {
      setSending(false);
    }
  };

  const confirmOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setConfirming(true);
    try {
      await apiRequest('/auth/verify-phone/confirm', {
        method: 'POST',
        body: JSON.stringify({ phone: phone.trim(), otp }),
      });
      toast.success('Mobile number verified');
      const roles = useAuthStore.getState().user?.roles ?? ['CUSTOMER'];
      router.push(getHomePathForRoles(roles));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Invalid or expired OTP.');
    } finally {
      setConfirming(false);
    }
  };

  const skipDestination = user ? getHomePathForRoles(user.roles) : '/login';

  return (
    <AuthSplitLayout
      title="Verify mobile number"
      subtitle="A verified +91 number enables booking check-in OTP delivery and urgent slot alerts."
    >
      <div className="space-y-5">
        {error && <Alert tone="danger">{error}</Alert>}

        <div className="space-y-1.5">
          <Label htmlFor="phone-input">Indian mobile number</Label>
          <div className="flex gap-2">
            <div className="flex h-10 items-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 font-mono text-sm tabular-nums text-[var(--text-secondary)]">
              +91
            </div>
            <Input
              id="phone-input"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="9876543210"
              className="font-mono tabular-nums"
            />
          </div>
        </div>

        {!otpSent ? (
          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled={sending || phone.length < 10}
            onClick={() => void sendOtp()}
          >
            {sending ? 'Sending 6-digit OTP' : 'Send verification OTP'}
          </Button>
        ) : (
          <form
            onSubmit={confirmOtp}
            className="space-y-4 border-t border-[var(--border-hairline)] pt-5"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Enter 6-digit OTP</Label>
                <button
                  type="button"
                  disabled={cooldown > 0 || sending}
                  onClick={() => void sendOtp()}
                  className="font-mono text-xs text-[var(--accent-primary)] hover:underline disabled:text-[var(--text-muted)] disabled:no-underline"
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
                </button>
              </div>
              <OtpInput value={otp} onChange={setOtp} disabled={confirming} />
            </div>

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={confirming || otp.length !== 6}
            >
              {confirming ? 'Verifying OTP' : 'Confirm mobile number'}
            </Button>
          </form>
        )}

        <div className="border-t border-[var(--border-hairline)] pt-4">
          <Link
            href={skipDestination}
            className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
          >
            Continue to workspace
          </Link>
        </div>
      </div>
    </AuthSplitLayout>
  );
}
