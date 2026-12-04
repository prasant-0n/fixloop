import { Decimal } from 'decimal.js';

export type CurrencyCode = 'INR';

export interface MoneyValue {
  amount: string; // Fixed-precision 2-decimal string, e.g., "1250.00"
  currency: CurrencyCode;
}

export function normalizeMoneyAmount(value: string | number | Decimal): string {
  const dec = new Decimal(value);
  if (!dec.isFinite() || dec.isNegative()) {
    throw new Error('Money amount must be a finite non-negative number');
  }
  return dec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

export function addMoney(a: MoneyValue, b: MoneyValue): MoneyValue {
  if (a.currency !== b.currency) {
    throw new Error(`Currency mismatch: ${a.currency} vs ${b.currency}`);
  }
  const sum = new Decimal(a.amount).plus(new Decimal(b.amount));
  return {
    amount: normalizeMoneyAmount(sum),
    currency: a.currency,
  };
}

export function sumLineItems(
  items: ReadonlyArray<{ quantity: string | number; unitPrice: string | number }>,
  currency: CurrencyCode = 'INR',
): MoneyValue {
  let total = new Decimal(0);
  for (const item of items) {
    const qty = new Decimal(item.quantity);
    const price = new Decimal(item.unitPrice);
    if (qty.isNegative() || price.isNegative()) {
      throw new Error('Line item quantity and unit price must be non-negative');
    }
    total = total.plus(qty.times(price));
  }
  return {
    amount: normalizeMoneyAmount(total),
    currency,
  };
}

export function formatINR(amount: string): string {
  const num = Number(normalizeMoneyAmount(amount));
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}
