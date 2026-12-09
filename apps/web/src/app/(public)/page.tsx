import Link from 'next/link';
import type { PublicTechnicianProfileDto, ServiceCategoryDto } from '@fixloop/contracts';
import { ArrowUpRight, CalendarCheck, FileCheck2, Lock, Wrench } from 'lucide-react';
import { Button, MoneyDisplay } from '@fixloop/ui';
import { HeroDispatchPreview } from '@/components/hero-dispatch-preview';
import { PinCoverageLedger } from '@/components/pin-coverage-ledger';
import { PublicFooter, PublicHeader } from '@/components/public-chrome';

export const dynamic = 'force-dynamic';

const FALLBACK_CATEGORIES: ReadonlyArray<{
  code: string;
  slug: string;
  name: string;
  description: string;
  minVisitFeeInr: string;
  medianSlaMinutes: number;
}> = [
  {
    code: 'CAT-01',
    slug: 'electrical',
    name: 'Home Electrical',
    description: 'Switchboards, MCB trips, inverter wiring, and ceiling fans',
    minVisitFeeInr: '199.00',
    medianSlaMinutes: 45,
  },
  {
    code: 'CAT-02',
    slug: 'plumbing',
    name: 'Plumbing',
    description: 'Concealed leaks, tap and valve replacements, and drainage lines',
    minVisitFeeInr: '249.00',
    medianSlaMinutes: 60,
  },
  {
    code: 'CAT-03',
    slug: 'ac-hvac',
    name: 'AC and HVAC Repair',
    description: 'Split servicing, coil cleaning, drain blocks, and cooling faults',
    minVisitFeeInr: '350.00',
    medianSlaMinutes: 90,
  },
  {
    code: 'CAT-04',
    slug: 'appliance-repair',
    name: 'Home Appliance Repair',
    description: 'Washing machines, refrigerators, microwaves, and RO purifiers',
    minVisitFeeInr: '250.00',
    medianSlaMinutes: 75,
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Submit a structured request',
    detail:
      'Pick a service category, add diagnostic photos and a preferred IST window, and validate your 6-digit PIN code while keeping your street address masked.',
  },
  {
    step: '02',
    title: 'Compare itemized INR estimates',
    detail:
      'KYC-verified technicians and provider workshops submit transparent visit, labour, and spare-part caps with explicit validity windows.',
  },
  {
    step: '03',
    title: 'Lock one conflict-free slot',
    detail:
      'Accepting a quote snapshots price and warranty terms while database exclusion constraints prevent overlapping technician appointments.',
  },
] as const;

async function fetchPublicDiscoveryData() {
  const apiBase = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
  try {
    const [catRes, techRes] = await Promise.all([
      fetch(`${apiBase}/api/v1/service-categories`, { cache: 'no-store' }),
      fetch(`${apiBase}/api/v1/public/technicians`, { cache: 'no-store' }),
    ]);

    const catsJson = catRes.ok
      ? ((await catRes.json()) as { data?: { categories?: ServiceCategoryDto[] } })
      : null;
    const techJson = techRes.ok
      ? ((await techRes.json()) as { data?: { technicians?: PublicTechnicianProfileDto[] } })
      : null;

    const categories =
      catsJson?.data?.categories && catsJson.data.categories.length > 0
        ? catsJson.data.categories.map((c) => ({
            code: c.code,
            slug: c.slug,
            name: c.name,
            description: c.description,
            minVisitFeeInr: c.minVisitFeeInr ?? '199.00',
            medianSlaMinutes: c.medianSlaMinutes ?? 60,
          }))
        : FALLBACK_CATEGORIES;

    const featuredTechCode = techJson?.data?.technicians?.[0]?.code ?? 'tech-318';
    return { categories, featuredTechCode };
  } catch {
    return { categories: FALLBACK_CATEGORIES, featuredTechCode: 'tech-318' };
  }
}

export default async function HomePage() {
  const { categories, featuredTechCode } = await fetchPublicDiscoveryData();

  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader />

      {/* Asymmetric Split Hero */}
      <section className="mx-auto w-full max-w-6xl px-6 py-12 md:px-8 md:py-20">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-5">
            <p className="font-mono text-xs text-[var(--text-muted)]">
              Verified repair dispatch · India (INR / IST)
            </p>
            <h1 className="mt-4 text-4xl font-medium leading-[1.08] tracking-[-0.025em] text-[var(--text-primary)] md:text-[44px]">
              Itemized home repairs with locked IST arrival slots
            </h1>
            <p className="mt-5 max-w-md text-base leading-7 text-[var(--text-secondary)]">
              Compare line-item INR quotes from KYC-verified local workshops before anyone arrives,
              then commit to one database-locked visit window.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-5">
              <Button asChild size="lg">
                <Link href="/register">Request a repair</Link>
              </Button>
              <Link
                href="/register?role=technician"
                className="text-sm font-medium text-[var(--text-primary)] underline decoration-[var(--border-strong)] underline-offset-4 transition-colors hover:text-[var(--accent-primary)]"
              >
                Join as a technician
              </Link>
            </div>
            <div className="mt-8 grid grid-cols-1 gap-4 border-t border-[var(--border-hairline)] pt-5 text-xs sm:grid-cols-3">
              <div>
                <p className="font-mono font-medium tabular-nums text-[var(--text-primary)]">
                  100%
                </p>
                <p className="mt-0.5 text-[var(--text-secondary)]">Itemized INR quotes</p>
              </div>
              <div>
                <p className="font-mono font-medium tabular-nums text-[var(--text-primary)]">
                  0 overlaps
                </p>
                <p className="mt-0.5 text-[var(--text-secondary)]">Exclusive IST slots</p>
              </div>
              <div>
                <p className="font-mono font-medium tabular-nums text-[var(--text-primary)]">
                  30 days
                </p>
                <p className="mt-0.5 text-[var(--text-secondary)]">Workmanship warranty</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <HeroDispatchPreview />
          </div>
        </div>
      </section>

      {/* Architectural 3-Column Hairline Workflow Grid */}
      <section
        id="workflow"
        className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]"
      >
        <div className="mx-auto max-w-6xl px-6 py-16 md:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-xl">
              <h2 className="text-2xl font-medium tracking-[-0.02em] text-[var(--text-primary)]">
                One auditable ledger from estimate to completion
              </h2>
              <p className="mt-2 text-sm text-[var(--text-secondary)]">
                Every state transition, price revision, and job photo is recorded without hidden
                visit markups.
              </p>
            </div>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              Three steps from intake to sign-off
            </span>
          </div>

          <div className="mt-10 grid divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] md:grid-cols-3 md:divide-x md:divide-y-0">
            {WORKFLOW_STEPS.map((item) => (
              <div key={item.step} className="py-6 md:px-6 md:first:pl-0 md:last:pr-0">
                <span className="font-mono text-xs font-medium tabular-nums text-[var(--accent-primary)]">
                  {item.step}
                </span>
                <h3 className="mt-3 text-base font-medium text-[var(--text-primary)]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* High-Contrast Proof Band: Live PIN Coverage + Address Masking Ledger */}
      <div id="coverage">
        <PinCoverageLedger categories={categories.map((c) => ({ slug: c.slug, name: c.name }))} />
      </div>

      {/* Architectural 4-Column Hairline Categories Grid */}
      <section id="categories" className="mx-auto w-full max-w-6xl px-6 py-16 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-medium tracking-[-0.02em] text-[var(--text-primary)]">
              Pilot service categories
            </h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              Configured per city PIN cluster with standardized inspection baselines.
            </p>
          </div>
          <Link
            href={`/technicians/${featuredTechCode}`}
            className="inline-flex items-center gap-1 font-mono text-xs text-[var(--accent-primary)] hover:underline"
          >
            Inspect verified technician profile
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          </Link>
        </div>

        <div className="mt-8 grid divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] bg-[var(--bg-surface)] sm:grid-cols-2 sm:divide-x lg:grid-cols-4 lg:divide-y-0">
          {categories.slice(0, 4).map((category) => (
            <div key={category.code} className="flex flex-col justify-between p-6">
              <div>
                <div className="flex items-center justify-between">
                  <Wrench className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                  <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                    {category.code}
                  </span>
                </div>
                <h3 className="mt-4 text-[15px] font-medium text-[var(--text-primary)]">
                  {category.name}
                </h3>
                <p className="mt-1.5 text-[13px] leading-5 text-[var(--text-secondary)]">
                  {category.description}
                </p>
              </div>

              <div className="mt-6 space-y-2 border-t border-[var(--border-hairline)] pt-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">Inspection from</span>
                  <MoneyDisplay amount={category.minVisitFeeInr} size="sm" />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">Median dispatch</span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {category.medianSlaMinutes}m IST
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Operational Safeguards */}
      <section
        id="standards"
        className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]"
      >
        <div className="mx-auto grid max-w-6xl gap-8 px-6 py-14 md:grid-cols-3 md:px-8">
          <div className="flex gap-3">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
            <div>
              <h3 className="text-sm font-medium text-[var(--text-primary)]">
                Masked residential addresses
              </h3>
              <p className="mt-1 text-[13px] leading-5 text-[var(--text-secondary)]">
                Only city and PIN code are shown during quoting; full street details unlock after
                booking confirmation.
              </p>
            </div>
          </div>

          <div className="flex gap-3">
            <FileCheck2
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]"
              strokeWidth={1.5}
            />
            <div>
              <h3 className="text-sm font-medium text-[var(--text-primary)]">
                Explicit change-order approval
              </h3>
              <p className="mt-1 text-[13px] leading-5 text-[var(--text-secondary)]">
                Accepted quotations are immutable snapshots; additional work requires explicit
                customer approval.
              </p>
            </div>
          </div>

          <div className="flex gap-3">
            <CalendarCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]"
              strokeWidth={1.5}
            />
            <div>
              <h3 className="text-sm font-medium text-[var(--text-primary)]">
                Atomic slot exclusivity
              </h3>
              <p className="mt-1 text-[13px] leading-5 text-[var(--text-secondary)]">
                PostgreSQL exclusion constraints prevent overlapping technician appointments under
                concurrent requests.
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="mt-auto">
        <PublicFooter />
      </div>
    </div>
  );
}
