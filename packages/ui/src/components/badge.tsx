import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/cn.js';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-xs font-medium leading-4',
  {
    variants: {
      tone: {
        neutral:
          'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[color:var(--text-secondary)]',
        accent:
          'border-[var(--accent-primary)]/20 bg-[var(--accent-subtle)] text-[color:var(--accent-primary)]',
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
  },
);

const dotColors = {
  neutral: 'bg-[var(--text-muted)]',
  accent: 'bg-[var(--accent-primary)]',
  positive: 'bg-[var(--status-positive)]',
  warning: 'bg-[var(--status-warning)]',
  danger: 'bg-[var(--status-danger)]',
} as const;

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

export function Badge({
  className,
  tone = 'neutral',
  dot = false,
  children,
  ...props
}: BadgeProps) {
  const key = tone ?? 'neutral';
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props}>
      {dot && (
        <span className={cn('h-1.5 w-1.5 rounded-full', dotColors[key])} aria-hidden="true" />
      )}
      {children}
    </span>
  );
}
