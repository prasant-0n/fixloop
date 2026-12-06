import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/cn.js';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[8px] font-medium transition-[color,background-color,border-color,transform] duration-150 ease-[var(--ease-standard)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        primary:
          'bg-[var(--accent-primary)] text-[color:var(--accent-foreground)] hover:bg-[var(--accent-primary-hover)]',
        ink: 'bg-[var(--text-primary)] text-[color:var(--bg-surface)] hover:opacity-90',
        secondary:
          'bg-[var(--bg-subtle)] text-[color:var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)]',
        outline:
          'bg-[var(--bg-surface)] text-[color:var(--text-primary)] border border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]',
        ghost:
          'text-[color:var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[color:var(--text-primary)]',
        danger:
          'bg-[var(--status-danger-bg)] text-[color:var(--status-danger)] border border-[var(--status-danger)]/20 hover:bg-[var(--status-danger)] hover:text-white',
      },
      size: {
        sm: 'h-8 px-3 text-[13px]',
        md: 'h-9 px-4 text-sm',
        lg: 'h-11 px-5 text-sm',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
    );
  },
);
Button.displayName = 'Button';
