import crypto from 'node:crypto';
import type { BookingStatus } from '@fixloop/contracts';
import { ConflictError, type TransitionGraph } from '@fixloop/shared-kernel';

export const BOOKING_TRANSITIONS: TransitionGraph<BookingStatus> = {
  PENDING_ACCEPTANCE: ['CONFIRMED', 'EXPIRED', 'CANCELLED'],
  CONFIRMED: ['IN_PROGRESS', 'CANCELLED', 'NO_SHOW'],
  IN_PROGRESS: ['COMPLETION_PENDING', 'FAILED_SERVICE'],
  COMPLETION_PENDING: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
  EXPIRED: [],
  NO_SHOW: [],
  FAILED_SERVICE: [],
};

export function hashCheckinOtp(otp: string): string {
  return crypto.createHash('sha256').update(otp).digest('hex');
}

export function generateCheckinOtp(): { plain: string; hash: string } {
  const plain = String(crypto.randomInt(1000, 10000));
  return { plain, hash: hashCheckinOtp(plain) };
}

export function generateBookingCode(): string {
  return `BKG-${crypto.randomInt(1000, 9999)}`;
}

export interface PgErrorDetails {
  code?: string;
  constraint?: string;
}

export function extractPgErrorDetails(err: unknown): PgErrorDetails {
  let cursor: unknown = err;
  for (let depth = 0; depth < 4 && cursor && typeof cursor === 'object'; depth += 1) {
    const rec = cursor as { code?: unknown; constraint?: unknown; cause?: unknown };
    if (typeof rec.code === 'string') {
      return {
        code: rec.code,
        constraint: typeof rec.constraint === 'string' ? rec.constraint : undefined,
      };
    }
    cursor = rec.cause;
  }
  return {};
}

export function mapBookingPgError(err: unknown): ConflictError | null {
  const { code, constraint } = extractPgErrorDetails(err);
  if (code === '23P01') {
    return new ConflictError(
      'BOOKING_SLOT_CONFLICT',
      'Technician already has a confirmed booking overlapping this IST slot',
      { constraint },
    );
  }
  if (code === '23505') {
    if (constraint?.includes('booking_assignments')) {
      return new ConflictError(
        'INVALID_STATE_TRANSITION',
        'Booking was already exclusively assigned to a technician',
        { constraint },
      );
    }
    if (constraint?.includes('quotation')) {
      return new ConflictError(
        'INVALID_STATE_TRANSITION',
        'A booking has already been created for this quotation',
        { constraint },
      );
    }
  }
  return null;
}

export function isWithinLateCancelCutoff(scheduledStartAt: Date, now: Date = new Date()): boolean {
  const twoHoursMs = 2 * 60 * 60_000;
  return scheduledStartAt.getTime() - now.getTime() < twoHoursMs;
}
