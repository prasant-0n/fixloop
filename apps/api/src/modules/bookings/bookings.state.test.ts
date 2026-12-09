import { describe, expect, it } from 'vitest';
import { assertTransition, InvalidStateTransitionError } from '@fixloop/shared-kernel';
import {
  BOOKING_TRANSITIONS,
  hashCheckinOtp,
  isWithinLateCancelCutoff,
  mapBookingPgError,
} from './bookings.state.js';

describe('Bookings state machine & PG constraint mapping', () => {
  it('blocks ordinary cancellation once booking reaches COMPLETED (Scenario #13)', () => {
    expect(() =>
      assertTransition('Booking', BOOKING_TRANSITIONS, 'COMPLETED', 'CANCELLED'),
    ).toThrow(InvalidStateTransitionError);

    expect(() =>
      assertTransition('Booking', BOOKING_TRANSITIONS, 'PENDING_ACCEPTANCE', 'CONFIRMED'),
    ).not.toThrow();
  });

  it('maps PostgreSQL 23P01 exclusion violation and assignment unique conflict cleanly', () => {
    const exclErr = {
      cause: { code: '23P01', constraint: 'bookings_no_overlapping_tech_slots_excl' },
    };
    const mappedSlot = mapBookingPgError(exclErr);
    expect(mappedSlot?.httpStatus).toBe(409);
    expect(mappedSlot?.code).toBe('BOOKING_SLOT_CONFLICT');

    const assignErr = {
      cause: { code: '23505', constraint: 'booking_assignments_active_unique_idx' },
    };
    const mappedAssign = mapBookingPgError(assignErr);
    expect(mappedAssign?.httpStatus).toBe(409);
  });

  it('computes SHA-256 OTP hashes and 2-hour late-cancel cutoffs', () => {
    expect(hashCheckinOtp('4829')).toHaveLength(64);
    const soon = new Date(Date.now() + 30 * 60_000);
    const future = new Date(Date.now() + 4 * 60 * 60_000);
    expect(isWithinLateCancelCutoff(soon)).toBe(true);
    expect(isWithinLateCancelCutoff(future)).toBe(false);
  });
});
