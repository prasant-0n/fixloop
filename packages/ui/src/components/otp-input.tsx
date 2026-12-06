'use client';

import * as React from 'react';
import { cn } from '../lib/cn.js';

export interface OtpInputProps {
  length?: number;
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  idPrefix?: string;
  className?: string;
  'aria-label'?: string;
}

export function OtpInput({
  length = 6,
  value,
  onChange,
  disabled = false,
  idPrefix = 'otp',
  className,
  'aria-label': ariaLabel = 'One-time verification code',
}: OtpInputProps) {
  const inputRefs = React.useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, idx) => value[idx] ?? '');

  const updateAt = (index: number, char: string) => {
    const clean = char.replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[index] = '';
      onChange(next.join(''));
      return;
    }

    if (clean.length > 1) {
      const pasted = clean.slice(0, length).split('');
      const merged = Array.from({ length }, (_, idx) => pasted[idx] ?? digits[idx] ?? '');
      onChange(merged.join(''));
      const focusIdx = Math.min(length - 1, pasted.length - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = clean;
    onChange(next.join(''));
    if (index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  return (
    <div role="group" aria-label={ariaLabel} className={cn('flex items-center gap-2', className)}>
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            inputRefs.current[index] = el;
          }}
          id={`${idPrefix}-${index}`}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          maxLength={length}
          disabled={disabled}
          value={digit}
          aria-label={`Digit ${index + 1} of ${length}`}
          onChange={(e) => updateAt(index, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !digits[index] && index > 0) {
              inputRefs.current[index - 1]?.focus();
            } else if (e.key === 'ArrowLeft' && index > 0) {
              inputRefs.current[index - 1]?.focus();
            } else if (e.key === 'ArrowRight' && index < length - 1) {
              inputRefs.current[index + 1]?.focus();
            }
          }}
          onFocus={(e) => e.target.select()}
          className="h-11 w-10 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-center font-mono text-base font-medium tabular-nums text-[var(--text-primary)] transition-colors duration-150 focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-subtle)] disabled:cursor-not-allowed disabled:opacity-50"
        />
      ))}
    </div>
  );
}
