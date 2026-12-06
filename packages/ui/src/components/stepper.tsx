import * as React from 'react';
import { Check } from 'lucide-react';
import { cn } from '../lib/cn.js';

export type StepStatus = 'completed' | 'current' | 'upcoming' | 'error';

export interface StepItem {
  id: string;
  title: string;
  detail?: string;
  status: StepStatus;
}

export interface StepperProps {
  steps: ReadonlyArray<StepItem>;
  className?: string;
}

export function Stepper({ steps, className }: StepperProps) {
  const currentIndex = Math.max(
    0,
    steps.findIndex((step) => step.status === 'current' || step.status === 'error'),
  );
  const currentStep = steps[currentIndex] ?? steps[0];

  return (
    <div className={cn('w-full', className)}>
      {/* Mobile compact summary */}
      {currentStep && (
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3 md:hidden">
          <div>
            <p className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
              Step {String(currentIndex + 1).padStart(2, '0')} of{' '}
              {String(steps.length).padStart(2, '0')}
            </p>
            <p className="mt-0.5 text-sm font-medium text-[var(--text-primary)]">
              {currentStep.title}
            </p>
          </div>
          {currentStep.detail && (
            <span className="text-xs text-[var(--text-secondary)]">{currentStep.detail}</span>
          )}
        </div>
      )}

      {/* Desktop horizontal architectural rail */}
      <ol
        aria-label="Progress steps"
        className="hidden divide-x divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] md:grid md:grid-flow-col md:auto-cols-fr"
      >
        {steps.map((step, idx) => {
          const isCurrent = step.status === 'current';
          const isCompleted = step.status === 'completed';
          const isError = step.status === 'error';

          return (
            <li
              key={step.id}
              aria-current={isCurrent ? 'step' : undefined}
              className={cn(
                'relative flex items-start gap-3 px-4 py-3.5',
                isCurrent && 'bg-[var(--accent-subtle)]/60',
                isError && 'bg-[var(--status-danger-bg)]/60',
              )}
            >
              {isCurrent && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[2px] bg-[var(--accent-primary)]"
                />
              )}
              <span
                className={cn(
                  'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] tabular-nums',
                  isCompleted && 'bg-[var(--accent-primary)] text-[color:var(--accent-foreground)]',
                  isCurrent &&
                    'border border-[var(--accent-primary)] bg-[var(--bg-surface)] text-[var(--accent-primary)]',
                  isError &&
                    'border border-[var(--status-danger)] bg-[var(--bg-surface)] text-[var(--status-danger)]',
                  step.status === 'upcoming' &&
                    'border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)]',
                )}
              >
                {isCompleted ? (
                  <Check className="h-3 w-3" strokeWidth={2} />
                ) : (
                  String(idx + 1).padStart(2, '0')
                )}
              </span>
              <div className="min-w-0">
                <div
                  className={cn(
                    'truncate text-[13px] font-medium',
                    isCurrent || isCompleted
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]',
                  )}
                >
                  {step.title}
                </div>
                {step.detail && (
                  <div className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                    {step.detail}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
