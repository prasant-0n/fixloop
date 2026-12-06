import Link from 'next/link';
import { Button } from '@fixloop/ui';

export function BrandMark() {
  return (
    <Link
      href="/"
      className="inline-flex items-center gap-2.5 rounded-[6px] text-base font-semibold tracking-tight text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
    >
      <span
        aria-hidden="true"
        className="flex h-6 w-6 items-center justify-center rounded-[6px] bg-[var(--accent-primary)] text-white"
      >
        <svg
          viewBox="0 0 16 16"
          className="h-3.5 w-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
        >
          <path d="M3 8h4l2-4 2 8 2-4h0" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span>FixLoop</span>
    </Link>
  );
}

export function PublicHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6 md:px-8">
        <div className="flex items-center gap-8">
          <BrandMark />
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-6 text-sm text-[var(--text-secondary)] md:flex"
          >
            <Link href="/#workflow" className="transition-colors hover:text-[var(--text-primary)]">
              How it works
            </Link>
            <Link href="/#coverage" className="transition-colors hover:text-[var(--text-primary)]">
              Coverage
            </Link>
            <Link
              href="/#categories"
              className="transition-colors hover:text-[var(--text-primary)]"
            >
              Categories
            </Link>
            <Link href="/#standards" className="transition-colors hover:text-[var(--text-primary)]">
              Guarantees
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-4">
          <Link
            href="/login"
            className="text-sm font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
          >
            Sign in
          </Link>
          <Button asChild size="sm">
            <Link href="/register">Book a repair</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
      <div className="mx-auto flex max-w-6xl flex-col justify-between gap-4 px-6 py-8 text-[13px] text-[var(--text-muted)] md:flex-row md:items-center md:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-medium text-[var(--text-secondary)]">FixLoop</span>
          <span>© 2026 FixLoop · Precision home-repair dispatch across India</span>
        </div>
        <div className="flex flex-wrap items-center gap-6">
          <Link href="/privacy" className="transition-colors hover:text-[var(--text-primary)]">
            Privacy notice
          </Link>
          <Link href="/terms" className="transition-colors hover:text-[var(--text-primary)]">
            Terms and safety
          </Link>
          <Link href="/grievance" className="transition-colors hover:text-[var(--text-primary)]">
            Grievance officer
          </Link>
          <span className="font-mono text-xs text-[var(--text-muted)]">INR · IST</span>
        </div>
      </div>
    </footer>
  );
}
