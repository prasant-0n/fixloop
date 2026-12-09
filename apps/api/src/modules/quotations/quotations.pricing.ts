import { Decimal } from 'decimal.js';
import type {
  ChangeOrderLineItemInput,
  ChangeOrderStatus,
  QuotationLineItemInput,
  QuotationStatus,
} from '@fixloop/contracts';
import {
  ValidationError,
  normalizeMoneyAmount,
  type TransitionGraph,
} from '@fixloop/shared-kernel';

export const QUOTATION_TRANSITIONS: TransitionGraph<QuotationStatus> = {
  DRAFT: ['SUBMITTED', 'REJECTED'],
  SUBMITTED: ['ACCEPTED', 'REJECTED', 'EXPIRED', 'SUPERSEDED'],
  ACCEPTED: [],
  REJECTED: [],
  EXPIRED: [],
  SUPERSEDED: [],
};

export const CHANGE_ORDER_TRANSITIONS: TransitionGraph<ChangeOrderStatus> = {
  PROPOSED: ['APPROVED', 'REJECTED', 'EXPIRED'],
  APPROVED: [],
  REJECTED: [],
  EXPIRED: [],
};

export interface ComputedQuotationLineItem {
  itemType: QuotationLineItemInput['itemType'];
  description: string;
  quantity: string;
  unitPriceInr: string;
  lineTotalInr: string;
  sortOrder: number;
}

export interface ComputedQuotationTotals {
  items: ComputedQuotationLineItem[];
  visitFeeInr: string;
  labourSubtotalInr: string;
  partsSubtotalInr: string;
  discountInr: string;
  taxInr: string;
  totalInr: string;
}

export function calculateQuotationPricing(input: {
  items: ReadonlyArray<QuotationLineItemInput>;
  discountInr: string;
  taxInr: string;
}): ComputedQuotationTotals {
  if (input.items.length === 0) {
    throw new ValidationError('Quotation must include at least one itemized line');
  }

  let visitFee = new Decimal(0);
  let labourSubtotal = new Decimal(0);
  let partsSubtotal = new Decimal(0);
  const computedItems: ComputedQuotationLineItem[] = [];

  for (let i = 0; i < input.items.length; i += 1) {
    const raw = input.items[i]!;
    const qty = new Decimal(raw.quantity).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    if (!qty.isFinite() || qty.lte(0)) {
      throw new ValidationError(`Line item ${i + 1} quantity must be positive`);
    }
    const unitPrice = new Decimal(raw.unitPriceInr).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    if (!unitPrice.isFinite() || unitPrice.isNegative()) {
      throw new ValidationError(`Line item ${i + 1} unit price cannot be negative`);
    }

    const lineTotal = qty.times(unitPrice).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    if (raw.itemType === 'VISIT_FEE') {
      visitFee = visitFee.plus(lineTotal);
    } else if (raw.itemType === 'LABOUR' || raw.itemType === 'DIAGNOSTIC') {
      labourSubtotal = labourSubtotal.plus(lineTotal);
    } else if (raw.itemType === 'PART') {
      partsSubtotal = partsSubtotal.plus(lineTotal);
    }

    computedItems.push({
      itemType: raw.itemType,
      description: raw.description.trim(),
      quantity: qty.toFixed(2),
      unitPriceInr: unitPrice.toFixed(2),
      lineTotalInr: lineTotal.toFixed(2),
      sortOrder: i,
    });
  }

  const grossSubtotal = visitFee.plus(labourSubtotal).plus(partsSubtotal);
  const discount = new Decimal(input.discountInr).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const tax = new Decimal(input.taxInr).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  if (!discount.isFinite() || discount.isNegative()) {
    throw new ValidationError('Discount cannot be negative');
  }
  if (discount.gt(grossSubtotal)) {
    throw new ValidationError('Discount INR cannot exceed quotation subtotal');
  }
  if (!tax.isFinite() || tax.isNegative()) {
    throw new ValidationError('Tax cannot be negative');
  }

  const total = grossSubtotal.minus(discount).plus(tax);

  return {
    items: computedItems,
    visitFeeInr: normalizeMoneyAmount(visitFee),
    labourSubtotalInr: normalizeMoneyAmount(labourSubtotal),
    partsSubtotalInr: normalizeMoneyAmount(partsSubtotal),
    discountInr: normalizeMoneyAmount(discount),
    taxInr: normalizeMoneyAmount(tax),
    totalInr: normalizeMoneyAmount(total),
  };
}

export interface ComputedChangeOrderLineItem {
  itemType: ChangeOrderLineItemInput['itemType'];
  description: string;
  quantity: string;
  unitPriceInr: string;
  lineTotalInr: string;
  sortOrder: number;
}

export interface ComputedChangeOrderTotals {
  items: ComputedChangeOrderLineItem[];
  additionalSubtotalInr: string;
  additionalTaxInr: string;
  additionalTotalInr: string;
}

export function calculateChangeOrderPricing(input: {
  items: ReadonlyArray<ChangeOrderLineItemInput>;
  taxInr: string;
}): ComputedChangeOrderTotals {
  if (input.items.length === 0) {
    throw new ValidationError('Change order must include at least one itemized line');
  }

  let subtotal = new Decimal(0);
  const computedItems: ComputedChangeOrderLineItem[] = [];

  for (let i = 0; i < input.items.length; i += 1) {
    const raw = input.items[i]!;
    const qty = new Decimal(raw.quantity).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    if (!qty.isFinite() || qty.lte(0)) {
      throw new ValidationError(`Change order item ${i + 1} quantity must be positive`);
    }
    const unitPrice = new Decimal(raw.unitPriceInr).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    if (!unitPrice.isFinite() || unitPrice.isNegative()) {
      throw new ValidationError(`Change order item ${i + 1} unit price cannot be negative`);
    }

    const lineTotal = qty.times(unitPrice).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    subtotal = subtotal.plus(lineTotal);

    computedItems.push({
      itemType: raw.itemType,
      description: raw.description.trim(),
      quantity: qty.toFixed(2),
      unitPriceInr: unitPrice.toFixed(2),
      lineTotalInr: lineTotal.toFixed(2),
      sortOrder: i,
    });
  }

  const tax = new Decimal(input.taxInr).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  if (!tax.isFinite() || tax.isNegative()) {
    throw new ValidationError('Tax cannot be negative');
  }

  const total = subtotal.plus(tax);
  return {
    items: computedItems,
    additionalSubtotalInr: normalizeMoneyAmount(subtotal),
    additionalTaxInr: normalizeMoneyAmount(tax),
    additionalTotalInr: normalizeMoneyAmount(total),
  };
}
