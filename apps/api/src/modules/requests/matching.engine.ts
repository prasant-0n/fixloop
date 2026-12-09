export type MatchingExcludedReason =
  | 'INACTIVE_ACCOUNT'
  | 'NOT_KYC_APPROVED'
  | 'BLOCKED_COUNTERPARTY'
  | 'SKILL_MISMATCH'
  | 'PIN_MISMATCH'
  | 'CAPACITY_REACHED'
  | 'SCHEDULE_UNAVAILABLE';

export interface CandidateEvaluationInput {
  technicianId: string;
  organizationId: string | null;
  accountStatus: string;
  kycStatus: string;
  isAvailableForDispatch: boolean;
  isBlocked?: boolean;
  skillKeys: ReadonlyArray<string>;
  servicePincodes: ReadonlyArray<string>;
  primaryCity: string;
  orgKycStatus: string | null;
  orgOffersRequestedService: boolean;
  orgServicePincodes: ReadonlyArray<string>;
  activeOpenQuotesCount: number;
  isScheduleAvailable: boolean;
}

export interface EvaluatedCandidate {
  technicianId: string;
  organizationId: string | null;
  status: 'OFFERED' | 'EXCLUDED';
  matchTier: number;
  rankPosition: number | null;
  excludedReason: MatchingExcludedReason | null;
}

export const MAX_BROADCAST_CANDIDATES = 10;
export const MAX_OPEN_OPPORTUNITIES_PER_TECH = 10;

export function evaluateMatchingCandidates(params: {
  requiredSkillKeys: ReadonlyArray<string>;
  targetPincode: string;
  targetCity: string;
  candidates: ReadonlyArray<CandidateEvaluationInput>;
}): EvaluatedCandidate[] {
  const requiredSkills = new Set(params.requiredSkillKeys);
  const targetCityLower = params.targetCity.trim().toLowerCase();

  const eligible: Array<CandidateEvaluationInput & { matchTier: number }> = [];
  const excluded: EvaluatedCandidate[] = [];

  for (const c of params.candidates) {
    if (c.accountStatus !== 'ACTIVE') {
      excluded.push({
        technicianId: c.technicianId,
        organizationId: c.organizationId,
        status: 'EXCLUDED',
        matchTier: 0,
        rankPosition: null,
        excludedReason: 'INACTIVE_ACCOUNT',
      });
      continue;
    }

    if (c.kycStatus !== 'APPROVED' || !c.isAvailableForDispatch) {
      excluded.push({
        technicianId: c.technicianId,
        organizationId: c.organizationId,
        status: 'EXCLUDED',
        matchTier: 0,
        rankPosition: null,
        excludedReason: 'NOT_KYC_APPROVED',
      });
      continue;
    }

    if (c.isBlocked) {
      excluded.push({
        technicianId: c.technicianId,
        organizationId: c.organizationId,
        status: 'EXCLUDED',
        matchTier: 0,
        rankPosition: null,
        excludedReason: 'BLOCKED_COUNTERPARTY',
      });
      continue;
    }

    const techHasSkill =
      requiredSkills.size === 0 || c.skillKeys.some((k) => requiredSkills.has(k));
    const orgProvidesSkill = c.orgKycStatus === 'APPROVED' && c.orgOffersRequestedService;

    if (!techHasSkill && !orgProvidesSkill) {
      excluded.push({
        technicianId: c.technicianId,
        organizationId: c.organizationId,
        status: 'EXCLUDED',
        matchTier: 0,
        rankPosition: null,
        excludedReason: 'SKILL_MISMATCH',
      });
      continue;
    }

    const exactPinMatch =
      c.servicePincodes.includes(params.targetPincode) ||
      (c.orgKycStatus === 'APPROVED' && c.orgServicePincodes.includes(params.targetPincode));
    const cityMatch = c.primaryCity.trim().toLowerCase() === targetCityLower;

    if (!exactPinMatch && !cityMatch) {
      excluded.push({
        technicianId: c.technicianId,
        organizationId: c.organizationId,
        status: 'EXCLUDED',
        matchTier: 0,
        rankPosition: null,
        excludedReason: 'PIN_MISMATCH',
      });
      continue;
    }

    if (c.activeOpenQuotesCount >= MAX_OPEN_OPPORTUNITIES_PER_TECH) {
      excluded.push({
        technicianId: c.technicianId,
        organizationId: c.organizationId,
        status: 'EXCLUDED',
        matchTier: 0,
        rankPosition: null,
        excludedReason: 'CAPACITY_REACHED',
      });
      continue;
    }

    if (!c.isScheduleAvailable) {
      excluded.push({
        technicianId: c.technicianId,
        organizationId: c.organizationId,
        status: 'EXCLUDED',
        matchTier: 0,
        rankPosition: null,
        excludedReason: 'SCHEDULE_UNAVAILABLE',
      });
      continue;
    }

    eligible.push({
      ...c,
      matchTier: exactPinMatch ? 1 : 2,
    });
  }

  eligible.sort(
    (a, b) =>
      a.matchTier - b.matchTier ||
      a.activeOpenQuotesCount - b.activeOpenQuotesCount ||
      a.technicianId.localeCompare(b.technicianId),
  );

  const offered = eligible
    .slice(0, MAX_BROADCAST_CANDIDATES)
    .map((item, idx): EvaluatedCandidate => ({
      technicianId: item.technicianId,
      organizationId: item.organizationId,
      status: 'OFFERED',
      matchTier: item.matchTier,
      rankPosition: idx + 1,
      excludedReason: null,
    }));

  const overflow = eligible.slice(MAX_BROADCAST_CANDIDATES).map((item): EvaluatedCandidate => ({
    technicianId: item.technicianId,
    organizationId: item.organizationId,
    status: 'EXCLUDED',
    matchTier: item.matchTier,
    rankPosition: null,
    excludedReason: 'CAPACITY_REACHED',
  }));

  return [...offered, ...overflow, ...excluded];
}
