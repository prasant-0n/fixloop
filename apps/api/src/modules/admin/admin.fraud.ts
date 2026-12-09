import type { FraudRuleKey } from '@fixloop/contracts';

export interface FraudThresholds {
  authFailureAlertThreshold: number;
  repeatedFailureThreshold: number;
  spamRequestHourlyThreshold: number;
}

export const DEFAULT_FRAUD_THRESHOLDS: FraudThresholds = {
  authFailureAlertThreshold: 5,
  repeatedFailureThreshold: 3,
  spamRequestHourlyThreshold: 5,
};

export interface DeterministicFraudCandidate {
  ruleKey: FraudRuleKey;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  subjectUserId: string;
  evidenceSummary: string;
  metrics: Record<string, unknown>;
}

export function evaluateDeterministicFraudSignals(params: {
  thresholds?: FraudThresholds;
  authFailureCounts: ReadonlyArray<{ userId: string; count: number }>;
  tokenReuseUserIds: ReadonlyArray<string>;
  repeatedBookingFailureCounts: ReadonlyArray<{ userId: string; count: number }>;
  spamRequestCounts: ReadonlyArray<{ userId: string; count: number }>;
  suspiciousReviewBursts: ReadonlyArray<{ userId: string; count: number }>;
}): DeterministicFraudCandidate[] {
  const t = params.thresholds ?? DEFAULT_FRAUD_THRESHOLDS;
  const deduped = new Map<string, DeterministicFraudCandidate>();

  const upsertCandidate = (candidate: DeterministicFraudCandidate) => {
    const key = `${candidate.ruleKey}:${candidate.subjectUserId}`;
    const prev = deduped.get(key);
    if (!prev) {
      deduped.set(key, candidate);
      return;
    }
    const rank = { LOW: 1, MEDIUM: 2, HIGH: 3 } as const;
    const nextSeverity =
      rank[candidate.severity] >= rank[prev.severity] ? candidate.severity : prev.severity;
    deduped.set(key, {
      ...prev,
      severity: nextSeverity,
      evidenceSummary: `${prev.evidenceSummary}; ${candidate.evidenceSummary}`,
      metrics: { ...prev.metrics, ...candidate.metrics },
    });
  };

  for (const row of params.authFailureCounts) {
    if (row.count >= t.authFailureAlertThreshold) {
      upsertCandidate({
        ruleKey: 'EXCESSIVE_AUTH_FAILURES',
        severity: row.count >= t.authFailureAlertThreshold * 2 ? 'HIGH' : 'MEDIUM',
        subjectUserId: row.userId,
        evidenceSummary: `${row.count} failed authentication attempts recorded within 15-minute window`,
        metrics: { failedAttempts: row.count, threshold: t.authFailureAlertThreshold },
      });
    }
  }

  for (const userId of params.tokenReuseUserIds) {
    upsertCandidate({
      ruleKey: 'EXCESSIVE_AUTH_FAILURES',
      severity: 'HIGH',
      subjectUserId: userId,
      evidenceSummary: 'Refresh token reuse anomaly detected (possible session compromise)',
      metrics: { reason: 'TOKEN_REUSE_DETECTED' },
    });
  }

  for (const row of params.repeatedBookingFailureCounts) {
    if (row.count >= t.repeatedFailureThreshold) {
      upsertCandidate({
        ruleKey: 'REPEATED_BOOKING_FAILURE',
        severity: row.count >= t.repeatedFailureThreshold + 2 ? 'HIGH' : 'MEDIUM',
        subjectUserId: row.userId,
        evidenceSummary: `${row.count} NO_SHOW or CANCELLED bookings accumulated across 30-day rolling window`,
        metrics: { failedBookings: row.count, threshold: t.repeatedFailureThreshold },
      });
    }
  }

  for (const row of params.spamRequestCounts) {
    if (row.count >= t.spamRequestHourlyThreshold) {
      upsertCandidate({
        ruleKey: 'SPAM_REQUEST_BURST',
        severity: 'MEDIUM',
        subjectUserId: row.userId,
        evidenceSummary: `${row.count} repair requests created within 1-hour burst window`,
        metrics: { requestsInHour: row.count, threshold: t.spamRequestHourlyThreshold },
      });
    }
  }

  for (const row of params.suspiciousReviewBursts) {
    if (row.count >= 3) {
      upsertCandidate({
        ruleKey: 'SUSPICIOUS_REVIEW_PATTERN',
        severity: 'MEDIUM',
        subjectUserId: row.userId,
        evidenceSummary: `${row.count} flagged or clustered reviews detected for moderation`,
        metrics: { flaggedReviews: row.count },
      });
    }
  }

  return Array.from(deduped.values());
}

const SENSITIVE_AUDIT_KEYS = new Set([
  'email',
  'phone',
  'phonenumber',
  'streetline1',
  'streetline2',
  'address',
  'passwordhash',
  'tokenhash',
  'fullname',
  'recipientname',
  'ipaddresshash',
]);

export function maskSensitiveAuditValue(value: unknown, includeUnmaskedPii: boolean): unknown {
  if (includeUnmaskedPii || value === null || value === undefined) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => maskSensitiveAuditValue(item, includeUnmaskedPii));
  }

  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_AUDIT_KEYS.has(k.toLowerCase())) {
        out[k] = '[MASKED]';
      } else {
        out[k] = maskSensitiveAuditValue(v, includeUnmaskedPii);
      }
    }
    return out;
  }

  return value;
}
