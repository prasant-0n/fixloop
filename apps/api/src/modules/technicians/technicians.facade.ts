import type { KycStatus } from '@fixloop/contracts';
import type { TechniciansRepository } from './technicians.repository.js';

export interface TechnicianEligibilitySummary {
  technicianId: string;
  userId: string;
  code: string;
  kycStatus: KycStatus;
  isAvailableForDispatch: boolean;
}

export class TechniciansFacade {
  constructor(private readonly repo: TechniciansRepository) {}

  async getTechnicianSummaryByUserId(userId: string): Promise<TechnicianEligibilitySummary | null> {
    const profile = await this.repo.runInTx((tx) => this.repo.findProfileByUserId(tx, userId));
    if (!profile) return null;
    return {
      technicianId: profile.id,
      userId: profile.userId,
      code: profile.code,
      kycStatus: profile.kycStatus as KycStatus,
      isAvailableForDispatch: profile.isAvailableForDispatch,
    };
  }
}
