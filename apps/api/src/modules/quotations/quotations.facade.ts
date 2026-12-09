import type { ChangeOrderDto, QuotationDto } from '@fixloop/contracts';
import type { QuotationsRepository } from './quotations.repository.js';

export class QuotationsFacade {
  constructor(private readonly repo: QuotationsRepository) {}

  async getQuotationById(quotationId: string): Promise<QuotationDto | null> {
    return this.repo.runInTx((tx) => this.repo.loadQuotationDto(tx, quotationId));
  }

  async listChangeOrdersForQuotation(quotationId: string): Promise<{
    changeOrders: ChangeOrderDto[];
    approvedAdditionalTotalInr: string;
  }> {
    return this.repo.listChangeOrdersForQuotation(quotationId);
  }
}
