import type { AdminKycQueueItemDto, KycDecision, OrganizationDto } from '@fixloop/contracts';
import { NotFoundError } from '@fixloop/shared-kernel';
import type { OrganizationsRepository } from './organizations.repository.js';

export class OrganizationsFacade {
  constructor(private readonly repo: OrganizationsRepository) {}

  async getPrimaryOrgForUser(userId: string) {
    return this.repo.getPrimaryOrgForUser(userId);
  }

  async isOrgManager(userId: string, orgId: string): Promise<'OK' | 'NOT_FOUND' | 'FORBIDDEN'> {
    return this.repo.runInTx(async (tx) => {
      const org = await this.repo.findOrganizationRowById(tx, orgId);
      if (!org) return 'NOT_FOUND';
      const member = await this.repo.findActiveMembership(tx, orgId, userId);
      if (!member || (member.memberRole !== 'OWNER' && member.memberRole !== 'MANAGER')) {
        return 'FORBIDDEN';
      }
      return 'OK';
    });
  }

  async isActiveOrgMember(orgId: string, userId: string): Promise<boolean> {
    return this.repo.runInTx(async (tx) => {
      const member = await this.repo.findActiveMembership(tx, orgId, userId);
      return Boolean(member);
    });
  }

  async listManagedOrganizationIds(userId: string): Promise<string[]> {
    const orgs = await this.repo.listOrganizationsForUser(userId);
    return orgs.map((o) => o.id);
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
