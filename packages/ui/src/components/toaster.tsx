'use client';

import { Toaster as SonnerToaster } from 'sonner';

export function Toaster() {
  return (
    <SonnerToaster
      position="top-right"
      toastOptions={{
        style: {
          background: 'var(--bg-surface)',
          color: 'var(--text-primary)',
          border: '1px solid var(--border-hairline)',
          borderRadius: '10px',
          boxShadow: 'var(--shadow-popover)',
        },
      }}
    />
  );
}
