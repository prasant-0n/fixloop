import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { PublicTechnicianProfileDto, TechnicianReviewsSummaryDto } from '@fixloop/contracts';
import { ArrowLeft, ShieldCheck, Star, Wrench } from 'lucide-react';
import { Button, StatusDot } from '@fixloop/ui';
import { PublicFooter, PublicHeader } from '@/components/public-chrome';

export const dynamic = 'force-dynamic';

const SAMPLE_DEMO_PROFILE: PublicTechnicianProfileDto & { isDemoSample: true } = {
  code: 'TECH-318',
  displayName: 'Karthik R.',
  headline: 'Senior Split & Inverter AC Specialist',
  yearsExperience: 6,
  primaryCity: 'Bengaluru',
  organizationCode: 'ORG-104',
  organizationName: 'CoolCare Workshop',
  kycStatus: 'APPROVED',
  skills: [
    { skillKey: 'ac-hvac', skillName: 'AC and HVAC Repair' },
    { skillKey: 'electrical', skillName: 'Home Electrical' },
    { skillKey: 'appliance-repair', skillName: 'Home Appliance Repair' },
  ],
  servicePincodes: ['560034', '560038', '560102'],
  defaultWarrantyDays: 30,
  isAvailableForDispatch: true,
  isDemoSample: true,
};

async function fetchPublicProfile(
  codeOrId: string,
): Promise<(PublicTechnicianProfileDto & { isDemoSample?: boolean }) | null> {
  const apiBase = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
  try {
    const res = await fetch(
      `${apiBase}/api/v1/public/technicians/${encodeURIComponent(codeOrId)}`,
      { cache: 'no-store' },
    );
    if (res.ok) {
      const json = (await res.json()) as { data?: PublicTechnicianProfileDto };
      if (json.data) return json.data;
    }
  } catch {
    // Fallback below only for explicit demo sample identifier
  }

  if (codeOrId.toLowerCase() === 'tech-318' || codeOrId.toLowerCase() === 'tech-demo-1') {
    return SAMPLE_DEMO_PROFILE;
  }
  return null;
}

async function fetchPublicReviews(codeOrId: string): Promise<TechnicianReviewsSummaryDto | null> {
  const apiBase = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
  try {
    const res = await fetch(
      `${apiBase}/api/v1/public/technicians/${encodeURIComponent(codeOrId)}/reviews`,
      { cache: 'no-store' },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: TechnicianReviewsSummaryDto };
    return json.data ?? null;
  } catch {
    return null;
  }
}

export default async function PublicTechnicianProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [profile, reviewsSummary] = await Promise.all([
    fetchPublicProfile(id),
    fetchPublicReviews(id),
  ]);
  if (!profile) {
    notFound();
  }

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
                <span className="font-mono text-xs text-[var(--text-muted)]">{profile.code}</span>
                <StatusDot tone="positive">KYC Verified</StatusDot>
                {profile.isDemoSample && (
                  <StatusDot tone="neutral">Sample profile preview</StatusDot>
                )}
              </div>
              <h1 className="mt-2 text-3xl font-medium tracking-[-0.02em] text-[var(--text-primary)]">
                {profile.displayName}
              </h1>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {profile.organizationName
                  ? `${profile.organizationName} (${profile.organizationCode})`
                  : 'Independent Verified Technician'}{' '}
                · {profile.primaryCity}
              </p>
              {profile.headline && (
                <p className="mt-2 text-sm text-[var(--text-primary)]">{profile.headline}</p>
              )}
            </div>

            <div className="grid grid-cols-2 divide-x divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] bg-[var(--bg-surface)] sm:grid-cols-4">
              <div className="px-5 py-4">
                <p className="text-xs text-[var(--text-muted)]">Field experience</p>
                <p className="mt-1 font-mono text-xl font-medium tabular-nums text-[var(--text-primary)]">
                  {profile.yearsExperience} yrs
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-xs text-[var(--text-muted)]">Customer rating</p>
                <p className="mt-1 flex items-center gap-1.5 font-mono text-xl font-medium tabular-nums text-[var(--text-primary)]">
                  <Star className="h-4 w-4 text-[var(--accent-primary)]" strokeWidth={1.5} />
                  {reviewsSummary?.averageRating !== null &&
                  reviewsSummary?.averageRating !== undefined
                    ? `${reviewsSummary.averageRating.toFixed(1)} (${reviewsSummary.reviewCount})`
                    : 'No reviews yet'}
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-xs text-[var(--text-muted)]">Dispatch eligibility</p>
                <p className="mt-1 font-mono text-xl font-medium text-[var(--text-primary)]">
                  {profile.isAvailableForDispatch ? 'Active' : 'Paused'}
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-xs text-[var(--text-muted)]">Standard warranty</p>
                <p className="mt-1 font-mono text-xl font-medium tabular-nums text-[var(--text-primary)]">
                  {profile.defaultWarrantyDays} days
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
                  {profile.skills.length === 0 ? (
                    <p className="mt-2 text-xs text-[var(--text-muted)]">
                      No trade skills published yet.
                    </p>
                  ) : (
                    <ul className="mt-2.5 space-y-2 text-sm text-[var(--text-primary)]">
                      {profile.skills.map((skill) => (
                        <li key={skill.skillKey} className="flex items-center gap-2">
                          <Wrench
                            className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                            strokeWidth={1.5}
                          />
                          <span>{skill.skillName}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <p className="text-xs font-medium text-[var(--text-secondary)]">
                    Covered PIN codes ({profile.primaryCity})
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {profile.servicePincodes.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">No PIN codes published.</p>
                    ) : (
                      profile.servicePincodes.map((pin) => (
                        <span
                          key={pin}
                          className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                        >
                          {pin}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h2 className="text-base font-medium text-[var(--text-primary)]">
                Verified booking reviews ({reviewsSummary?.reviewCount ?? 0})
              </h2>
              {!reviewsSummary || reviewsSummary.reviews.length === 0 ? (
                <p className="mt-2 text-xs text-[var(--text-muted)]">
                  Only customers with completed bookings on FixLoop can leave verified reviews.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {reviewsSummary.reviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                          <span>{rev.customerDisplayName}</span>
                          {rev.bookingCode && (
                            <span className="font-mono text-[11px] text-[var(--text-muted)]">
                              {rev.bookingCode}
                            </span>
                          )}
                        </div>
                        <span className="font-mono font-medium tabular-nums text-[var(--accent-primary)]">
                          {rev.rating} / 5
                        </span>
                      </div>
                      {rev.title && (
                        <p className="mt-1.5 text-sm font-medium text-[var(--text-primary)]">
                          {rev.title}
                        </p>
                      )}
                      <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                        {rev.comment}
                      </p>
                      {rev.technicianResponse && (
                        <div className="mt-3 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-3 text-xs">
                          <span className="font-medium text-[var(--text-primary)]">
                            Technician response:
                          </span>{' '}
                          <span className="text-[var(--text-secondary)]">
                            {rev.technicianResponse}
                          </span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <aside className="lg:col-span-4">
            <div className="sticky top-24 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
                <ShieldCheck className="h-4 w-4 text-[var(--accent-primary)]" strokeWidth={1.5} />
                <span>Direct contact stays masked</span>
              </div>
              <p className="mt-2 text-[13px] leading-5 text-[var(--text-secondary)]">
                Phone number, email, tax identifiers, and personal verification records stay
                excluded from public SSR profiles under FixLoop DPDP policy.
              </p>
              <div className="mt-5 space-y-2.5 border-t border-[var(--border-hairline)] pt-5">
                <Button asChild size="lg" className="w-full">
                  <Link href="/customer/requests/new">
                    Request a quote
                    {profile.servicePincodes[0] ? ` in PIN ${profile.servicePincodes[0]}` : ''}
                  </Link>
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
