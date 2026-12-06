import * as React from 'react';
import { cn } from '../lib/cn.js';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  showCount?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, showCount = false, maxLength, value, defaultValue, ...props }, ref) => {
    const currentLen =
      typeof value === 'string'
        ? value.length
        : typeof defaultValue === 'string'
          ? defaultValue.length
          : 0;

    return (
      <div className="space-y-1">
        <textarea
          ref={ref}
          maxLength={maxLength}
          value={value}
          defaultValue={defaultValue}
          className={cn(
            'flex min-h-[88px] w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 focus-visible:border-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-subtle)] disabled:cursor-not-allowed disabled:opacity-50',
            className,
          )}
          {...props}
        />
        {showCount && typeof maxLength === 'number' && (
          <div className="text-right font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
            {currentLen} / {maxLength}
          </div>
        )}
      </div>
    );
  },
);
Textarea.displayName = 'Textarea';
