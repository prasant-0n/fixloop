import { describe, expect, it } from 'vitest';
import {
  MAX_BROADCAST_CANDIDATES,
  evaluateMatchingCandidates,
  type CandidateEvaluationInput,
} from './matching.engine.js';

function makeCandidate(
  overrides: Partial<CandidateEvaluationInput> = {},
): CandidateEvaluationInput {
  return {
    technicianId: 'tech-1',
    organizationId: null,
    accountStatus: 'ACTIVE',
    kycStatus: 'APPROVED',
    isAvailableForDispatch: true,
    skillKeys: ['ac-hvac'],
    servicePincodes: ['560034'],
    primaryCity: 'Bengaluru',
    orgKycStatus: null,
    orgOffersRequestedService: false,
    orgServicePincodes: [],
    activeOpenQuotesCount: 0,
    isScheduleAvailable: true,
    ...overrides,
  };
}

describe('Deterministic Matching Engine', () => {
  it('excludes candidates deterministically with structured audit reason codes', () => {
    const results = evaluateMatchingCandidates({
      requiredSkillKeys: ['ac-hvac'],
      targetPincode: '560034',
      targetCity: 'Bengaluru',
      candidates: [
        makeCandidate({ technicianId: 't-inactive', accountStatus: 'SUSPENDED' }),
        makeCandidate({ technicianId: 't-nokyc', kycStatus: 'PENDING' }),
        makeCandidate({ technicianId: 't-skill', skillKeys: ['plumbing'] }),
        makeCandidate({ technicianId: 't-pin', servicePincodes: ['411001'], primaryCity: 'Pune' }),
        makeCandidate({ technicianId: 't-cap', activeOpenQuotesCount: 10 }),
        makeCandidate({ technicianId: 't-sched', isScheduleAvailable: false }),
        makeCandidate({ technicianId: 't-valid' }),
      ],
    });

    const byId = new Map(results.map((r) => [r.technicianId, r]));
    expect(byId.get('t-inactive')?.excludedReason).toBe('INACTIVE_ACCOUNT');
    expect(byId.get('t-nokyc')?.excludedReason).toBe('NOT_KYC_APPROVED');
    expect(byId.get('t-skill')?.excludedReason).toBe('SKILL_MISMATCH');
    expect(byId.get('t-pin')?.excludedReason).toBe('PIN_MISMATCH');
    expect(byId.get('t-cap')?.excludedReason).toBe('CAPACITY_REACHED');
    expect(byId.get('t-sched')?.excludedReason).toBe('SCHEDULE_UNAVAILABLE');
    expect(byId.get('t-valid')?.status).toBe('OFFERED');
    expect(byId.get('t-valid')?.rankPosition).toBe(1);
  });

  it('ranks exact PIN match ahead of city fallback, breaks ties by active load, and caps broadcast at 10', () => {
    const candidates: CandidateEvaluationInput[] = [
      makeCandidate({
        technicianId: 'tech-city-low-load',
        servicePincodes: ['560102'],
        primaryCity: 'Bengaluru',
        activeOpenQuotesCount: 0,
      }),
      makeCandidate({
        technicianId: 'tech-pin-high-load',
        servicePincodes: ['560034'],
        activeOpenQuotesCount: 4,
      }),
      makeCandidate({
        technicianId: 'tech-pin-low-load',
        servicePincodes: ['560034'],
        activeOpenQuotesCount: 1,
      }),
      ...Array.from({ length: 10 }, (_, idx) =>
        makeCandidate({
          technicianId: `tech-extra-${String(idx).padStart(2, '0')}`,
          servicePincodes: ['560034'],
          activeOpenQuotesCount: 5,
        }),
      ),
    ];

    const results = evaluateMatchingCandidates({
      requiredSkillKeys: ['ac-hvac'],
      targetPincode: '560034',
      targetCity: 'Bengaluru',
      candidates,
    });

    const offered = results.filter((r) => r.status === 'OFFERED');
    expect(offered).toHaveLength(MAX_BROADCAST_CANDIDATES);
    expect(offered[0]?.technicianId).toBe('tech-pin-low-load');
    expect(offered[1]?.technicianId).toBe('tech-pin-high-load');

    const overflowed = results.filter((r) => r.status === 'EXCLUDED');
    expect(overflowed.length).toBeGreaterThanOrEqual(3);
    // City fallback ranked last after Tier 1 PIN matches, capped out beyond top 10
    expect(overflowed.some((o) => o.technicianId === 'tech-city-low-load')).toBe(true);
  });
});
