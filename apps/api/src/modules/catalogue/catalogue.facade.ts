import type { ServiceDto } from '@fixloop/contracts';
import type { CatalogueRepository } from './catalogue.repository.js';

export class CatalogueFacade {
  constructor(private readonly repo: CatalogueRepository) {}

  async getActiveService(serviceId: string): Promise<ServiceDto | null> {
    const srv = await this.repo.findServiceByIdOrSlug(serviceId);
    return srv && srv.isActive ? srv : null;
  }

  async getFixedPriceAmountInr(serviceId: string, organizationId?: string): Promise<string | null> {
    const srv = await this.repo.findServiceByIdOrSlug(serviceId);
    if (!srv || !srv.isActive || srv.pricingModel === 'QUOTE') {
      return null;
    }
    if (organizationId) {
      const offerings = await this.repo.listProviderOfferings(organizationId);
      const match = offerings.find((o) => o.serviceId === srv.id && o.isActive);
      if (match?.basePriceInr) {
        return match.basePriceInr;
      }
      if (match) {
        return match.visitFeeInr;
      }
    }
    return srv.minEstimateInr;
  }
}
