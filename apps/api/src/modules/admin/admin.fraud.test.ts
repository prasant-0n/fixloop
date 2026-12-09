import { describe, expect, it } from 'vitest';
import { evaluateDeterministicFraudSignals, maskSensitiveAuditValue } from './admin.fraud.js';

describe('Admin deterministic fraud rules & audit PII masking', () => {
  it('flags excessive failed logins, token reuse, booking failures, and spam bursts above policy thresholds', () => {
    const signals = evaluateDeterministicFraudSignals({
      thresholds: {
        authFailureAlertThreshold: 5,
        repeatedFailureThreshold: 3,
        spamRequestHourlyThreshold: 5,
      },
      authFailureCounts: [
        { userId: 'u-auth', count: 10 },
        { userId: 'u-ok', count: 2 },
      ],
      tokenReuseUserIds: ['u-auth', 'u-reuse'],
      repeatedBookingFailureCounts: [{ userId: 'u-bkg', count: 3 }],
      spamRequestCounts: [{ userId: 'u-spam', count: 6 }],
      suspiciousReviewBursts: [{ userId: 'u-rev', count: 4 }],
    });

    expect(signals).toHaveLength(5);
    expect(signals.find((s) => s.subjectUserId === 'u-auth')?.severity).toBe('HIGH');
    expect(signals.find((s) => s.subjectUserId === 'u-reuse')?.ruleKey).toBe(
      'EXCESSIVE_AUTH_FAILURES',
    );
    expect(signals.find((s) => s.subjectUserId === 'u-bkg')?.ruleKey).toBe(
      'REPEATED_BOOKING_FAILURE',
    );
    expect(signals.find((s) => s.subjectUserId === 'u-spam')?.ruleKey).toBe('SPAM_REQUEST_BURST');
    expect(signals.find((s) => s.subjectUserId === 'u-rev')?.ruleKey).toBe(
      'SUSPICIOUS_REVIEW_PATTERN',
    );
  });

  it('masks sensitive PII keys recursively unless includeUnmaskedPii is enabled', () => {
    const raw = {
      email: 'customer@example.in',
      nested: {
        phone: '+919876543210',
        status: 'ACTIVE',
      },
    };

    const masked = maskSensitiveAuditValue(raw, false) as {
      email: string;
      nested: { phone: string; status: string };
    };
    expect(masked.email).toBe('[MASKED]');
    expect(masked.nested.phone).toBe('[MASKED]');
    expect(masked.nested.status).toBe('ACTIVE');

    const unmasked = maskSensitiveAuditValue(raw, true) as typeof raw;
    expect(unmasked.email).toBe('customer@example.in');
  });
});
