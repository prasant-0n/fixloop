import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/cn.js';

const alertVariants = cva('rounded-[8px] border px-3.5 py-2.5 text-[13px] leading-5', {
  variants: {
    tone: {
      neutral:
        'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[color:var(--text-primary)]',
      positive:
        'border-[var(--status-positive)]/20 bg-[var(--status-positive-bg)] text-[color:var(--status-positive)]',
      warning:
        'border-[var(--status-warning)]/20 bg-[var(--status-warning-bg)] text-[color:var(--status-warning)]',
      danger:
        'border-[var(--status-danger)]/20 bg-[var(--status-danger-bg)] text-[color:var(--status-danger)]',
    },
  },
  defaultVariants: {
    tone: 'neutral',
  },
});

export interface AlertProps
  extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof alertVariants> {}

export function Alert({ className, tone, ...props }: AlertProps) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn(alertVariants({ tone }), className)}
      {...props}
    />
  );
}
