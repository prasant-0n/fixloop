'use client';

import * as React from 'react';
import { DayPicker, type DayPickerProps } from 'react-day-picker';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../lib/cn.js';

export type CalendarProps = DayPickerProps;

export function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn(
        'w-fit rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-[var(--text-primary)]',
        className,
      )}
      classNames={{
        months: 'flex flex-col gap-4 sm:flex-row',
        month: 'space-y-3',
        month_caption: 'relative flex h-8 items-center justify-center',
        caption_label: 'text-sm font-medium text-[var(--text-primary)]',
        nav: 'flex items-center justify-between',
        button_previous:
          'absolute left-0 top-0 inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]',
        button_next:
          'absolute right-0 top-0 inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]',
        month_grid: 'w-full border-collapse',
        weekdays: 'flex',
        weekday: 'w-9 pb-2 text-center font-mono text-[11px] font-normal text-[var(--text-muted)]',
        week: 'mt-1 flex w-full',
        day: 'relative h-9 w-9 p-0 text-center text-sm',
        day_button:
          'inline-flex h-9 w-9 items-center justify-center rounded-[8px] font-mono text-[13px] tabular-nums text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] aria-selected:bg-[var(--accent-primary)] aria-selected:text-[var(--accent-foreground)] aria-selected:hover:bg-[var(--accent-primary-hover)]',
        today:
          '[&>button]:border [&>button]:border-[var(--border-strong)] [&>button]:bg-[var(--bg-subtle)]',
        outside: '[&>button]:text-[var(--text-muted)] [&>button]:opacity-50',
        disabled: '[&>button]:pointer-events-none [&>button]:opacity-35',
        selected:
          '[&>button]:bg-[var(--accent-primary)] [&>button]:text-[var(--accent-foreground)] [&>button]:border-transparent',
        hidden: 'invisible',
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === 'left' ? (
            <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
          ) : (
            <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
          ),
      }}
      {...props}
    />
  );
}
