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
}
