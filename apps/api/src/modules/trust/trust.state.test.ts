import { describe, expect, it } from 'vitest';
import {
  assertDisputeBookingEligible,
  assertDisputeTransitionAllowed,
  assertReviewEligible,
  assertSupportTicketTransitionAllowed,
  computeSupportSlaDeadlines,
} from './trust.state.js';

describe('Trust state machines & eligibility guards', () => {
  it('enforces post-completion review eligibility with 422 on non-COMPLETED bookings', () => {
    expect(() => assertReviewEligible('COMPLETED')).not.toThrow();
    expect(() => assertReviewEligible('IN_PROGRESS')).toThrow(/COMPLETED/);
    expect(() => assertReviewEligible('COMPLETION_PENDING')).toThrow(/COMPLETED/);
    expect(() => assertReviewEligible('CANCELLED')).toThrow(/COMPLETED/);
  });

  it('validates independent dispute lifecycle transitions and rejects invalid paths', () => {
    expect(() => assertDisputeBookingEligible('COMPLETED')).not.toThrow();
    expect(() => assertDisputeBookingEligible('CONFIRMED')).not.toThrow();
    expect(() => assertDisputeBookingEligible('DRAFT')).toThrow(/dispute/i);

    expect(() => assertDisputeTransitionAllowed('OPENED', 'UNDER_REVIEW')).not.toThrow();
    expect(() => assertDisputeTransitionAllowed('UNDER_REVIEW', 'RESOLVED')).not.toThrow();
    expect(() => assertDisputeTransitionAllowed('RESOLVED', 'ESCALATED')).not.toThrow();
    expect(() => assertDisputeTransitionAllowed('CLOSED', 'OPENED')).toThrow(/Dispute/);
  });

  it('validates support ticket transitions and deterministic SLA deadlines', () => {
    expect(() => assertSupportTicketTransitionAllowed('OPEN', 'IN_PROGRESS')).not.toThrow();
    expect(() => assertSupportTicketTransitionAllowed('CLOSED', 'OPEN')).toThrow(/SupportTicket/);

    const base = new Date('2026-12-01T10:00:00.000Z');
    const urgent = computeSupportSlaDeadlines('URGENT', base);
    const low = computeSupportSlaDeadlines('LOW', base);
    expect(urgent.firstResponseDueAt.getTime() - base.getTime()).toBe(3600_000);
    expect(low.resolutionDueAt.getTime() - base.getTime()).toBe(48 * 3600_000);
  });
});
