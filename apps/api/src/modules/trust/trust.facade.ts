import type { TrustRepository } from './trust.repository.js';

export class TrustFacade {
  constructor(private readonly repo: TrustRepository) {}

  async listBlockedCounterpartyUserIds(userId: string): Promise<Set<string>> {
    return this.repo.runInTx((tx) => this.repo.listBlockedCounterpartyUserIds(tx, userId));
  }
}
