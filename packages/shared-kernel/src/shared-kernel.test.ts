import { describe, expect, it } from 'vitest';
import { addMoney, assertTransition, InvalidStateTransitionError, sumLineItems } from './index.js';

describe('money helpers', () => {
  it('avoids IEEE-754 floating-point errors when adding 0.10 + 0.20', () => {
    const res = addMoney({ amount: '0.10', currency: 'INR' }, { amount: '0.20', currency: 'INR' });
    expect(res).toEqual({ amount: '0.30', currency: 'INR' });
  });

  it('calculates itemized totals cleanly', () => {
    const total = sumLineItems([
      { quantity: 2, unitPrice: '499.95' },
      { quantity: 1, unitPrice: '150.00' },
    ]);
    expect(total).toEqual({ amount: '1149.90', currency: 'INR' });
  });
});

describe('state machine', () => {
  const graph = {
    DRAFT: ['SUBMITTED', 'CANCELLED'],
    SUBMITTED: ['MATCHING', 'CANCELLED'],
    MATCHING: [],
    CANCELLED: [],
  } as const;

  it('allows valid transition', () => {
    expect(() => assertTransition('RepairRequest', graph, 'DRAFT', 'SUBMITTED')).not.toThrow();
  });

  it('rejects invalid transition with InvalidStateTransitionError', () => {
    expect(() => assertTransition('RepairRequest', graph, 'DRAFT', 'MATCHING')).toThrow(
      InvalidStateTransitionError,
    );
  });
});
