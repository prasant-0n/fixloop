import type { ServiceDto } from '@fixloop/contracts';
import type { CatalogueRepository } from './catalogue.repository.js';

export class CatalogueFacade {
  constructor(private readonly repo: CatalogueRepository) {}

  async getActiveService(serviceId: string): Promise<ServiceDto | null> {
    const srv = await this.repo.findServiceByIdOrSlug(serviceId);
    return srv && srv.isActive ? srv : null;
  }
}
