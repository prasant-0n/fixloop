import type { DisputeStatus, SupportPriority, SupportTicketStatus } from '@fixloop/contracts';
import { InvalidStateTransitionError, UnprocessableEntityError } from '@fixloop/shared-kernel';

export const DISPUTE_TRANSITIONS: Record<DisputeStatus, ReadonlyArray<DisputeStatus>> = {
  OPENED: [
    'UNDER_REVIEW',
    'INVESTIGATION',
    'AWAITING_INFORMATION',
    'ESCALATED',
    'RESOLVED',
    'REJECTED',
    'CLOSED',
  ],
  UNDER_REVIEW: [
    'INVESTIGATION',
    'AWAITING_INFORMATION',
    'ESCALATED',
    'RESOLVED',
    'REJECTED',
    'CLOSED',
  ],
  INVESTIGATION: ['AWAITING_INFORMATION', 'ESCALATED', 'RESOLVED', 'REJECTED', 'CLOSED'],
  AWAITING_INFORMATION: [
    'UNDER_REVIEW',
    'INVESTIGATION',
    'ESCALATED',
    'RESOLVED',
    'REJECTED',
    'CLOSED',
  ],
  ESCALATED: [
    'UNDER_REVIEW',
    'INVESTIGATION',
    'AWAITING_INFORMATION',
    'RESOLVED',
    'REJECTED',
    'CLOSED',
  ],
  RESOLVED: ['CLOSED', 'ESCALATED'],
  REJECTED: ['CLOSED', 'ESCALATED'],
  CLOSED: [],
};

export const SUPPORT_TICKET_TRANSITIONS: Record<
  SupportTicketStatus,
  ReadonlyArray<SupportTicketStatus>
> = {
  OPEN: ['IN_PROGRESS', 'AWAITING_CUSTOMER', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  IN_PROGRESS: ['AWAITING_CUSTOMER', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  AWAITING_CUSTOMER: ['IN_PROGRESS', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  ESCALATED: ['IN_PROGRESS', 'AWAITING_CUSTOMER', 'RESOLVED', 'CLOSED'],
  RESOLVED: ['IN_PROGRESS', 'ESCALATED', 'CLOSED'],
  CLOSED: [],
};

const ELIGIBLE_DISPUTE_BOOKING_STATUSES = new Set([
  'CONFIRMED',
  'IN_PROGRESS',
  'COMPLETION_PENDING',
  'COMPLETED',
  'FAILED_SERVICE',
  'NO_SHOW',
  'CANCELLED',
]);

export function assertReviewEligible(bookingStatus: string): void {
  if (bookingStatus !== 'COMPLETED') {
    throw new UnprocessableEntityError(
      'REVIEW_NOT_ELIGIBLE',
      `Only COMPLETED bookings are eligible for reviews (current status: ${bookingStatus})`,
    );
  }
}

export function assertDisputeBookingEligible(bookingStatus: string): void {
  if (!ELIGIBLE_DISPUTE_BOOKING_STATUSES.has(bookingStatus)) {
    throw new UnprocessableEntityError(
      'DISPUTE_NOT_ELIGIBLE',
      `Cannot open dispute for booking in status ${bookingStatus}`,
    );
  }
}

export function assertDisputeTransitionAllowed(from: DisputeStatus, to: DisputeStatus): void {
  if (from === to) return;
  const allowed = DISPUTE_TRANSITIONS[from];
  if (!allowed.includes(to)) {
    throw new InvalidStateTransitionError('Dispute', from, to);
  }
}

export function assertSupportTicketTransitionAllowed(
  from: SupportTicketStatus,
  to: SupportTicketStatus,
): void {
  if (from === to) return;
  const allowed = SUPPORT_TICKET_TRANSITIONS[from];
  if (!allowed.includes(to)) {
    throw new InvalidStateTransitionError('SupportTicket', from, to);
  }
}

export function computeSupportSlaDeadlines(
  priority: SupportPriority,
  now: Date = new Date(),
): { firstResponseDueAt: Date; resolutionDueAt: Date } {
  const hoursByPriority: Record<SupportPriority, { first: number; resolve: number }> = {
    URGENT: { first: 1, resolve: 4 },
    HIGH: { first: 2, resolve: 12 },
    MEDIUM: { first: 6, resolve: 24 },
    LOW: { first: 12, resolve: 48 },
  };
  const cfg = hoursByPriority[priority];
  return {
    firstResponseDueAt: new Date(now.getTime() + cfg.first * 3600_000),
    resolutionDueAt: new Date(now.getTime() + cfg.resolve * 3600_000),
  };
}
