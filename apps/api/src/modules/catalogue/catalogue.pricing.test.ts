import { describe, expect, it } from 'vitest';
import { ValidationError } from '@fixloop/shared-kernel';
import {
  validateProviderOfferingPricing,
  validateServicePricingRules,
} from './catalogue.pricing.js';

describe('Catalogue decimal.js pricing validation', () => {
  it('normalizes valid catalog service pricing bounds', () => {
    const validated = validateServicePricingRules({
      defaultVisitFee: '350',
      minEstimateInr: '499.5',
      maxEstimateInr: '1850',
    });

    expect(validated).toEqual({
      defaultVisitFee: '350.00',
      minEstimateInr: '499.50',
      maxEstimateInr: '1850.00',
    });
  });

  it('rejects inverted min/max estimates or visit fees above ceiling', () => {
    expect(() =>
      validateServicePricingRules({
        defaultVisitFee: '350.00',
        minEstimateInr: '2000.00',
        maxEstimateInr: '1500.00',
      }),
    ).toThrowError(ValidationError);

    expect(() =>
      validateServicePricingRules({
        defaultVisitFee: '2500.00',
        minEstimateInr: '300.00',
        maxEstimateInr: '1800.00',
      }),
    ).toThrowError(ValidationError);
  });

  it('validates provider offering pricing rules against catalog constraints', () => {
    const fixedOk = validateProviderOfferingPricing({
      servicePricingModel: 'QUOTE_OR_FIXED',
      offeringPricingType: 'FIXED',
      visitFeeInr: '199',
      basePriceInr: '599.00',
      serviceMinEstimateInr: '299.00',
      serviceMaxEstimateInr: '950.00',
    });
    expect(fixedOk).toEqual({
      visitFeeInr: '199.00',
      basePriceInr: '599.00',
    });

    // FIXED on QUOTE-only service fails
    expect(() =>
      validateProviderOfferingPricing({
        servicePricingModel: 'QUOTE',
        offeringPricingType: 'FIXED',
        visitFeeInr: '250.00',
        basePriceInr: '600.00',
        serviceMinEstimateInr: '300.00',
        serviceMaxEstimateInr: '3000.00',
      }),
    ).toThrowError(ValidationError);

    // FIXED missing basePriceInr fails
    expect(() =>
      validateProviderOfferingPricing({
        servicePricingModel: 'FIXED',
        offeringPricingType: 'FIXED',
        visitFeeInr: '199.00',
        basePriceInr: null,
        serviceMinEstimateInr: '299.00',
        serviceMaxEstimateInr: '950.00',
      }),
    ).toThrowError(ValidationError);

    // basePriceInr < visitFeeInr fails
    expect(() =>
      validateProviderOfferingPricing({
        servicePricingModel: 'QUOTE_OR_FIXED',
        offeringPricingType: 'FIXED',
        visitFeeInr: '400.00',
        basePriceInr: '350.00',
        serviceMinEstimateInr: '200.00',
        serviceMaxEstimateInr: '1500.00',
      }),
    ).toThrowError(ValidationError);
  });
});
