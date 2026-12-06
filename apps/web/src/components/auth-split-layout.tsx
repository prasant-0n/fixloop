import type { ReactNode } from 'react';
import { Clock, FileSpreadsheet, ShieldCheck } from 'lucide-react';
import { BrandMark } from './public-chrome';

interface AuthSplitLayoutProps {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
}

const TRUST_ROWS = [
  {
    icon: FileSpreadsheet,
    title: 'Itemized INR quotations',
    detail: 'Visit fee, labour, and spare-part caps are snapshotted before work starts.',
  },
  {
    icon: ShieldCheck,
    title: 'Address masking by default',
    detail: 'Street details stay hidden during quoting until a booking is confirmed.',
  },
  {
    icon: Clock,
    title: 'Rotating session security',
    detail: 'Short-lived access tokens paired with HttpOnly refresh reuse detection.',
  },
];

export function AuthSplitLayout({ title, subtitle, children }: AuthSplitLayoutProps) {
  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      <aside className="hidden flex-col justify-between border-r border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-8 lg:col-span-5 lg:flex">
        <div>
          <BrandMark />
          <div className="mt-14 max-w-sm">
            <p className="font-mono text-xs text-[var(--text-muted)]">
              FixLoop operations platform
            </p>
            <h2 className="mt-3 text-2xl font-medium leading-8 tracking-[-0.02em] text-[var(--text-primary)]">
              Transparent estimates and conflict-safe repair scheduling
            </h2>
            <div className="mt-8 space-y-5">
              {TRUST_ROWS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="flex items-start gap-3">
                    <Icon
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]"
                      strokeWidth={1.5}
                    />
                    <div>
                      <div className="text-sm font-medium text-[var(--text-primary)]">
                        {item.title}
                      </div>
                      <p className="mt-0.5 text-[13px] leading-5 text-[var(--text-secondary)]">
                        {item.detail}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-8 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[var(--text-primary)]">REQ-2041 · INR 1,150.00</span>
                <span className="text-[var(--text-muted)]">14:30–16:00 IST</span>
              </div>
            </div>
          </div>
        </div>

        <p className="font-mono text-xs text-[var(--text-muted)]">
          INR · Asia/Kolkata (IST) · Auditable state transitions
        </p>
      </aside>

      <div className="flex flex-col justify-center bg-[var(--bg-canvas)] px-6 py-10 lg:col-span-7 lg:px-16">
        <div className="mb-8 lg:hidden">
          <BrandMark />
        </div>
        <div className="mx-auto w-full max-w-md">
          <h1 className="text-2xl font-medium tracking-[-0.02em] text-[var(--text-primary)]">
            {title}
          </h1>
          {subtitle && <p className="mt-1.5 text-sm text-[var(--text-secondary)]">{subtitle}</p>}
          <div className="mt-6 border-t border-[var(--border-hairline)] pt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
