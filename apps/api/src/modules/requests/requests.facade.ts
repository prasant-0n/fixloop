import type { RepairRequestDto } from '@fixloop/contracts';
import type { RequestsRepository } from './requests.repository.js';

export class RequestsFacade {
  constructor(private readonly repo: RequestsRepository) {}

  async getRepairRequestSummary(requestId: string): Promise<RepairRequestDto | null> {
    return this.repo.runInTx((tx) => this.repo.loadRequestDto(tx, requestId));
  }
}
