'use client';

import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { Button, EmptyState } from '@fixloop/ui';

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-6 py-16">
      <div className="w-full max-w-lg">
        <EmptyState
          icon={AlertTriangle}
          title="Unable to render this view"
          description={
            error.digest
              ? `An unexpected client error occurred (reference ${error.digest}).`
              : 'An unexpected client error occurred. Retry or return to the home view.'
          }
          action={
            <>
              <Button type="button" size="sm" onClick={() => reset()}>
                Try again
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/">Return home</Link>
              </Button>
            </>
          }
        />
      </div>
    </div>
  );
}
