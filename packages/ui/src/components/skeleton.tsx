import * as React from 'react';
import { cn } from '../lib/cn.js';

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn('rounded-[6px] bg-[var(--bg-subtle)]', className)}
      {...props}
    />
  );
}

export function SkeletonLine({ className }: { className?: string }) {
  return <Skeleton className={cn('h-4 w-full', className)} />;
}

export function SkeletonTableRow({ columns = 4 }: { columns?: number }) {
  return (
    <tr className="h-11">
      {Array.from({ length: columns }).map((_, index) => (
        <td key={index} className="px-4 py-2.5">
          <Skeleton className={cn('h-3.5', index === 0 ? 'w-24' : 'w-full max-w-[140px]')} />
        </td>
      ))}
    </tr>
  );
}

export function SkeletonSplitPane() {
  return (
    <div className="grid gap-6 lg:grid-cols-12" aria-hidden="true">
      <div className="space-y-3 lg:col-span-7">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-56 w-full rounded-[12px]" />
      </div>
      <div className="space-y-3 lg:col-span-5">
        <Skeleton className="h-72 w-full rounded-[12px]" />
      </div>
    </div>
  );
}
