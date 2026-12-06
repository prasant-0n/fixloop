import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/cn.js';

const statusDotTextVariants = cva(
  'inline-flex items-center gap-2 whitespace-nowrap text-[13px] font-medium leading-4',
  {
    variants: {
      tone: {
        neutral: 'text-[color:var(--text-secondary)]',
        accent: 'text-[color:var(--accent-primary)]',
        positive: 'text-[color:var(--status-positive)]',
        warning: 'text-[color:var(--status-warning)]',
        danger: 'text-[color:var(--status-danger)]',
      },
    },
    defaultVariants: {
      tone: 'neutral',
    },
  },
);

const DOT_COLOR_MAP = {
  neutral: 'bg-[var(--text-muted)]',
  accent: 'bg-[var(--accent-primary)]',
  positive: 'bg-[var(--status-positive)]',
  warning: 'bg-[var(--status-warning)]',
  danger: 'bg-[var(--status-danger)]',
} as const;

export interface StatusDotProps
  extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof statusDotTextVariants> {}

export function StatusDot({ className, tone = 'neutral', children, ...props }: StatusDotProps) {
  const key = tone ?? 'neutral';
  return (
    <span className={cn(statusDotTextVariants({ tone }), className)} {...props}>
      <span
        className={cn('h-1.5 w-1.5 shrink-0 rounded-full', DOT_COLOR_MAP[key])}
        aria-hidden="true"
      />
      <span>{children}</span>
    </span>
  );
}
