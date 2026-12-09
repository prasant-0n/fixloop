import { Decimal } from 'decimal.js';
import type { PricingModel, ProviderPricingType } from '@fixloop/contracts';
import { normalizeMoneyAmount, ValidationError } from '@fixloop/shared-kernel';

export interface ValidatedServicePricing {
  defaultVisitFee: string;
  minEstimateInr: string;
  maxEstimateInr: string;
}

export function validateServicePricingRules(input: {
  defaultVisitFee: string;
  minEstimateInr: string;
  maxEstimateInr: string;
}): ValidatedServicePricing {
  let visitFee: Decimal;
  let minEst: Decimal;
  let maxEst: Decimal;

  try {
    visitFee = new Decimal(normalizeMoneyAmount(input.defaultVisitFee));
    minEst = new Decimal(normalizeMoneyAmount(input.minEstimateInr));
    maxEst = new Decimal(normalizeMoneyAmount(input.maxEstimateInr));
  } catch {
    throw new ValidationError('Service pricing amounts must be non-negative INR decimals');
  }

  if (minEst.greaterThan(maxEst)) {
    throw new ValidationError('minEstimateInr cannot exceed maxEstimateInr');
  }
  if (visitFee.greaterThan(maxEst)) {
    throw new ValidationError('defaultVisitFee cannot exceed maxEstimateInr');
  }

  return {
    defaultVisitFee: visitFee.toFixed(2),
    minEstimateInr: minEst.toFixed(2),
    maxEstimateInr: maxEst.toFixed(2),
  };
}

export interface ValidatedOfferingPricing {
  visitFeeInr: string;
  basePriceInr: string | null;
}

export function validateProviderOfferingPricing(params: {
  servicePricingModel: PricingModel;
  offeringPricingType: ProviderPricingType;
  visitFeeInr: string;
  basePriceInr?: string | null;
  serviceMinEstimateInr: string;
  serviceMaxEstimateInr: string;
}): ValidatedOfferingPricing {
  let visitFee: Decimal;
  let basePrice: Decimal | null = null;
  const serviceMax = new Decimal(params.serviceMaxEstimateInr);

  try {
    visitFee = new Decimal(normalizeMoneyAmount(params.visitFeeInr));
    if (
      params.basePriceInr !== undefined &&
      params.basePriceInr !== null &&
      params.basePriceInr !== ''
    ) {
      basePrice = new Decimal(normalizeMoneyAmount(params.basePriceInr));
    }
  } catch {
    throw new ValidationError('Offering monetary amounts must be valid non-negative INR decimals');
  }

  if (visitFee.greaterThan(serviceMax)) {
    throw new ValidationError(
      `Visit fee INR ${visitFee.toFixed(2)} exceeds service catalog ceiling INR ${serviceMax.toFixed(2)}`,
    );
  }

  if (params.offeringPricingType === 'FIXED') {
    if (params.servicePricingModel === 'QUOTE') {
      throw new ValidationError(
        'Selected catalog service only supports itemized quotes, not FIXED pricing',
      );
    }
    if (!basePrice) {
      throw new ValidationError('FIXED pricing offerings must specify basePriceInr');
    }
    if (basePrice.lessThan(visitFee)) {
      throw new ValidationError('basePriceInr must be at least visitFeeInr');
    }
    if (basePrice.greaterThan(serviceMax)) {
      throw new ValidationError(
        `basePriceInr INR ${basePrice.toFixed(2)} exceeds catalog maximum INR ${serviceMax.toFixed(2)}`,
      );
    }
  }

  return {
    visitFeeInr: visitFee.toFixed(2),
    basePriceInr: basePrice ? basePrice.toFixed(2) : null,
  };
}
