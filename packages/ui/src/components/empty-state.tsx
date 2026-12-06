import * as React from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../lib/cn.js';

export interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-6 py-12 text-center',
        className,
      )}
      {...props}
    >
      {Icon && (
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.5} />
        </div>
      )}
      <h3 className="text-sm font-medium text-[var(--text-primary)]">{title}</h3>
      {description && (
        <p className="mt-1 max-w-sm text-[13px] leading-5 text-[var(--text-secondary)]">
          {description}
        </p>
      )}
      {action && <div className="mt-4 flex items-center gap-3">{action}</div>}
    </div>
  );
}
