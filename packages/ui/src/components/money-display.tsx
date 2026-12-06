import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/cn.js';

const moneyVariants = cva('font-mono tabular-nums whitespace-nowrap', {
  variants: {
    size: {
      sm: 'text-xs font-normal',
      md: 'text-sm font-medium',
      lg: 'text-lg font-medium tracking-[-0.01em]',
      xl: 'text-2xl font-medium tracking-[-0.015em]',
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export interface MoneyDisplayProps
  extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof moneyVariants> {
  amount: string | number;
  currencyLabel?: string;
  delta?: boolean;
}

export function MoneyDisplay({
  amount,
  size = 'md',
  currencyLabel = 'INR',
  delta = false,
  className,
  ...props
}: MoneyDisplayProps) {
  const numeric = typeof amount === 'number' ? amount : Number(amount);
  const valid = Number.isFinite(numeric);
  const absFormatted = valid ? INR_FORMATTER.format(Math.abs(numeric)) : String(amount);
  const prefix = delta && valid ? (numeric >= 0 ? '+ ' : '- ') : numeric < 0 && valid ? '- ' : '';
  const toneClass = delta
    ? numeric > 0
      ? 'text-[color:var(--status-warning)]'
      : 'text-[color:var(--status-positive)]'
    : 'text-[color:var(--text-primary)]';

  return (
    <span className={cn(moneyVariants({ size }), toneClass, className)} {...props}>
      {prefix}
      {currencyLabel ? `${currencyLabel} ` : ''}
      {absFormatted}
    </span>
  );
}
