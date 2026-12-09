import type { RoleKey } from '@fixloop/contracts';
import type { IamRepository } from './iam.repository.js';
import type { UserSummary } from './iam.types.js';

export class IamFacade {
  constructor(private readonly repo: IamRepository) {}

  async getUserSummary(userId: string): Promise<UserSummary | null> {
    const dto = await this.repo.getAuthUserDtoById(userId);
    if (!dto) return null;
    return {
      id: dto.id,
      email: dto.email,
      fullName: dto.fullName,
      accountStatus: dto.accountStatus,
      roles: dto.roles,
    };
  }

  async ensureUserHasRole(userId: string, roleKey: RoleKey, assignedBy: string): Promise<void> {
    await this.repo.runInTx(async (tx) => {
      const role = await this.repo.findRoleByKey(tx, roleKey);
      if (!role) return;
      await this.repo.assignUserRole(tx, { userId, roleId: role.id, assignedBy });
    });
  }
}
