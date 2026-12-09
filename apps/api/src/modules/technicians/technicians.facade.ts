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

  async getApprovedTechnicianByCodeOrId(
    codeOrId: string,
  ): Promise<TechnicianEligibilitySummary | null> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(codeOrId);
    const profile = await this.repo.runInTx(async (tx) => {
      if (isUuid) return this.repo.findProfileById(tx, codeOrId);
      const list = await this.repo.listTechniciansForAdminQueue();
      const hit = list.find((t) => t.code.toUpperCase() === codeOrId.toUpperCase());
      return hit ? this.repo.findProfileById(tx, hit.entityId) : null;
    });
    if (!profile || profile.kycStatus !== 'APPROVED') return null;
    return {
      technicianId: profile.id,
      userId: profile.userId,
      code: profile.code,
      kycStatus: profile.kycStatus as KycStatus,
      isAvailableForDispatch: profile.isAvailableForDispatch,
    };
  }
}
