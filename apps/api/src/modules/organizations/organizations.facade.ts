import type { AdminKycQueueItemDto, KycDecision, OrganizationDto } from '@fixloop/contracts';
import { NotFoundError } from '@fixloop/shared-kernel';
import type { OrganizationsRepository } from './organizations.repository.js';

export class OrganizationsFacade {
  constructor(private readonly repo: OrganizationsRepository) {}

  async getPrimaryOrgForUser(userId: string) {
    return this.repo.getPrimaryOrgForUser(userId);
  }

  async listOrganizationsForKycQueue(): Promise<AdminKycQueueItemDto[]> {
    return this.repo.listOrganizationsForAdminQueue();
  }

  async decideOrganizationKyc(params: {
    orgId: string;
    reviewerUserId: string;
    reviewerRole: string | null;
    decision: KycDecision;
    reasonCode?: string;
    notes: string;
    requestId: string;
  }): Promise<OrganizationDto> {
    return this.repo.runInTx(async (tx) => {
      const existing = await this.repo.findOrganizationRowById(tx, params.orgId);
      if (!existing) {
        throw new NotFoundError('Organization not found');
      }
      await this.repo.decideOrganizationKycTx(tx, params);
      const updated = await this.repo.loadOrganizationDto(tx, params.orgId);
      if (!updated) throw new NotFoundError('Organization not found');
      return updated;
    });
  }
}
