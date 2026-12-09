import { describe, expect, it } from 'vitest';
import {
  calculateChangeOrderPricing,
  calculateQuotationPricing,
  QUOTATION_TRANSITIONS,
} from './quotations.pricing.js';

describe('Quotations decimal pricing & state graph', () => {
  it('computes itemized INR totals with decimal precision without IEEE-754 drift', () => {
    const result = calculateQuotationPricing({
      items: [
        {
          itemType: 'VISIT_FEE',
          description: 'Doorstep AC inspection fee',
          quantity: '1.00',
          unitPriceInr: '199.00',
        },
        {
          itemType: 'LABOUR',
          description: 'Nitrogen pressure test & drain flush',
          quantity: '1.50',
          unitPriceInr: '333.33',
        },
        {
          itemType: 'PART',
          description: 'Copper flare nut & valve core',
          quantity: '2.00',
          unitPriceInr: '125.15',
        },
      ],
      discountInr: '50.00',
      taxInr: '90.00',
    });

    expect(result.visitFeeInr).toBe('199.00');
    expect(result.labourSubtotalInr).toBe('500.00');
    expect(result.partsSubtotalInr).toBe('250.30');
    // 199 + 500 + 250.30 - 50 + 90 = 989.30
    expect(result.totalInr).toBe('989.30');
  });

  it('rejects discounts exceeding gross subtotal', () => {
    expect(() =>
      calculateQuotationPricing({
        items: [
          {
            itemType: 'LABOUR',
            description: 'Valve inspection',
            quantity: '1.00',
            unitPriceInr: '250.00',
          },
        ],
        discountInr: '300.00',
        taxInr: '0.00',
      }),
    ).toThrow(/cannot exceed/i);
  });

  it('computes change order additional subtotals cleanly and freezes terminal ACCEPTED state', () => {
    const co = calculateChangeOrderPricing({
      items: [
        {
          itemType: 'PART',
          description: '35 MFD outdoor condenser capacitor',
          quantity: '1.00',
          unitPriceInr: '420.50',
        },
        {
          itemType: 'LABOUR',
          description: 'Capacitor replacement & current clamp check',
          quantity: '1.00',
          unitPriceInr: '150.00',
        },
      ],
      taxInr: '29.50',
    });

    expect(co.additionalSubtotalInr).toBe('570.50');
    expect(co.additionalTotalInr).toBe('600.00');
    expect(QUOTATION_TRANSITIONS.ACCEPTED).toEqual([]);
  });
});
