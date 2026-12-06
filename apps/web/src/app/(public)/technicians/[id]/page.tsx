import Link from 'next/link';
import { ArrowLeft, ShieldCheck, Wrench } from 'lucide-react';
import { Button, MoneyDisplay, StatusDot } from '@fixloop/ui';
import { PublicFooter, PublicHeader } from '@/components/public-chrome';

const SAMPLE_PROFILES: Record<
  string,
  {
    id: string;
    name: string;
    orgName: string;
    city: string;
    pins: ReadonlyArray<string>;
    skills: ReadonlyArray<string>;
    completedJobs: number;
    rating: string;
    onTimeRate: string;
    warrantyDays: number;
    recentJobs: ReadonlyArray<{
      code: string;
      category: string;
      locality: string;
      dateIst: string;
      totalInr: string;
    }>;
  }
> = {
  'tech-318': {
    id: 'TECH-318',
    name: 'Karthik R.',
    orgName: 'CoolCare Workshop (ORG-104)',
    city: 'Bengaluru',
    pins: ['560034', '560038', '560102'],
    skills: ['AC & HVAC Repair', 'Home Electrical', 'Appliance Diagnostics'],
    completedJobs: 214,
    rating: '4.9',
    onTimeRate: '96.4%',
    warrantyDays: 30,
    recentJobs: [
      {
        code: 'BKG-8811',
        category: 'AC & HVAC Repair',
        locality: 'Koramangala · 560034',
        dateIst: '04 Dec 2026',
        totalInr: '1450.00',
      },
      {
        code: 'BKG-8794',
        category: 'Home Electrical',
        locality: 'Indiranagar · 560038',
        dateIst: '03 Dec 2026',
        totalInr: '850.00',
      },
      {
        code: 'BKG-8762',
        category: 'AC & HVAC Repair',
        locality: 'HSR Layout · 560102',
        dateIst: '01 Dec 2026',
        totalInr: '2200.00',
      },
    ],
  },
};

export default async function PublicTechnicianProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const profile = SAMPLE_PROFILES[id.toLowerCase()] ?? SAMPLE_PROFILES['tech-318']!;

  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader />

      <div className="mx-auto w-full max-w-6xl flex-1 px-6 py-10 md:px-8 md:py-14">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
          Back to marketplace
        </Link>

        <div className="mt-6 grid gap-10 lg:grid-cols-12">
          <div className="space-y-8 lg:col-span-8">
            <div className="border-b border-[var(--border-hairline)] pb-6">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-xs text-[var(--text-muted)]">{profile.id}</span>
                <StatusDot tone="positive">KYC Verified</StatusDot>
              </div>
              <h1 className="mt-2 text-3xl font-medium tracking-[-0.02em] text-[var(--text-primary)]">
                {profile.name}
              </h1>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {profile.orgName} · {profile.city}
              </p>
            </div>

            <div className="grid grid-cols-3 divide-x divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] bg-[var(--bg-surface)]">
              <div className="px-5 py-4">
                <p className="text-xs text-[var(--text-muted)]">Completed jobs</p>
                <p className="mt-1 font-mono text-xl font-medium tabular-nums text-[var(--text-primary)]">
                  {profile.completedJobs}
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-xs text-[var(--text-muted)]">Customer rating</p>
                <p className="mt-1 font-mono text-xl font-medium tabular-nums text-[var(--text-primary)]">
                  {profile.rating} / 5.0
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-xs text-[var(--text-muted)]">On-time IST arrival</p>
                <p className="mt-1 font-mono text-xl font-medium tabular-nums text-[var(--text-primary)]">
                  {profile.onTimeRate}
                </p>
              </div>
            </div>

            <div>
              <h2 className="text-base font-medium text-[var(--text-primary)]">
                Verified trade skills & PIN clusters
              </h2>
              <div className="mt-4 grid gap-6 border-y border-[var(--border-hairline)] py-5 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-medium text-[var(--text-secondary)]">
                    Approved trades
                  </p>
                  <ul className="mt-2.5 space-y-2 text-sm text-[var(--text-primary)]">
                    {profile.skills.map((skill) => (
                      <li key={skill} className="flex items-center gap-2">
                        <Wrench
                          className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                          strokeWidth={1.5}
                        />
                        <span>{skill}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="text-xs font-medium text-[var(--text-secondary)]">
                    Covered PIN codes ({profile.city})
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {profile.pins.map((pin) => (
                      <span
                        key={pin}
                        className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                      >
                        {pin}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-base font-medium text-[var(--text-primary)]">
                  Recent completed bookings (anonymized)
                </h2>
                <span className="font-mono text-xs text-[var(--text-muted)]">
                  {profile.warrantyDays}-day warranty norm
                </span>
              </div>
              <div className="mt-3 divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                {profile.recentJobs.map((job) => (
                  <div
                    key={job.code}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13px]"
                  >
                    <div className="flex items-center gap-4">
                      <span className="font-mono text-xs text-[var(--text-muted)]">{job.code}</span>
                      <span className="font-medium text-[var(--text-primary)]">{job.category}</span>
                      <span className="font-mono text-xs text-[var(--text-secondary)]">
                        {job.locality}
                      </span>
                    </div>
                    <div className="flex items-center gap-5">
                      <span className="font-mono text-xs text-[var(--text-muted)]">
                        {job.dateIst}
                      </span>
                      <MoneyDisplay amount={job.totalInr} size="sm" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <aside className="lg:col-span-4">
            <div className="sticky top-24 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
                <ShieldCheck className="h-4 w-4 text-[var(--accent-primary)]" strokeWidth={1.5} />
                <span>Direct contact stays masked</span>
              </div>
              <p className="mt-2 text-[13px] leading-5 text-[var(--text-secondary)]">
                Phone number and personal identity records stay protected under FixLoop DPDP policy
                until your booking slot is confirmed.
              </p>
              <div className="mt-5 space-y-2.5 border-t border-[var(--border-hairline)] pt-5">
                <Button asChild size="lg" className="w-full">
                  <Link href="/customer/requests/new">Request a quote in PIN 560034</Link>
                </Button>
                <Button asChild variant="outline" size="md" className="w-full">
                  <Link href="/register">Create FixLoop account</Link>
                </Button>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <PublicFooter />
    </div>
  );
}
