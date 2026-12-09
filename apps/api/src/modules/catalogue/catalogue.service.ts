import type { Redis } from 'ioredis';
import type { Logger } from '@fixloop/logger';
import type {
  CreateServiceCategoryRequest,
  CreateServiceRequest,
  PinCoverageSummaryDto,
  ProviderServiceOfferingDto,
  PublicTechnicianProfileDto,
  ServiceCategoryDto,
  ServiceDto,
  UpdateServiceCategoryRequest,
  UpdateServiceRequest,
  UpsertProviderServiceRequest,
} from '@fixloop/contracts';
import { ConflictError, ForbiddenError, NotFoundError } from '@fixloop/shared-kernel';
import type { ActorContext } from '../../shared/auth/auth.middleware.js';
import type { OrganizationsFacade } from '../organizations/organizations.facade.js';
import {
  validateProviderOfferingPricing,
  validateServicePricingRules,
} from './catalogue.pricing.js';
import { CatalogueRepository } from './catalogue.repository.js';

const CACHE_TTL_SECONDS = 300;
const CATEGORIES_CACHE_KEY = 'catalogue:v1:categories';
const SERVICES_ALL_CACHE_KEY = 'catalogue:v1:services:all';

export interface CatalogueServiceDeps {
  repo: CatalogueRepository;
  organizationsFacade: OrganizationsFacade;
  valkey: Pick<Redis, 'get' | 'set' | 'del' | 'status'>;
  logger: Logger;
}

export class CatalogueService {
  constructor(private readonly deps: CatalogueServiceDeps) {}

  private async readCache<T>(key: string): Promise<T | null> {
    if (this.deps.valkey.status !== 'ready') return null;
    try {
      const raw = await this.deps.valkey.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  private async writeCache(key: string, value: unknown): Promise<void> {
    if (this.deps.valkey.status !== 'ready') return;
    try {
      await this.deps.valkey.set(key, JSON.stringify(value), 'EX', CACHE_TTL_SECONDS);
    } catch (err) {
      this.deps.logger.warn({ err, key }, 'Valkey catalogue cache write failed');
    }
  }

  async invalidateCatalogueCache(): Promise<void> {
    if (this.deps.valkey.status !== 'ready') return;
    try {
      await this.deps.valkey.del(CATEGORIES_CACHE_KEY, SERVICES_ALL_CACHE_KEY);
    } catch (err) {
      this.deps.logger.warn({ err }, 'Valkey catalogue cache invalidation failed');
    }
  }

  async listCategories(): Promise<ServiceCategoryDto[]> {
    const cached = await this.readCache<ServiceCategoryDto[]>(CATEGORIES_CACHE_KEY);
    if (cached) return cached;

    const fresh = await this.deps.repo.listActiveCategories();
    await this.writeCache(CATEGORIES_CACHE_KEY, fresh);
    return fresh;
  }

  async listServices(categorySlug?: string): Promise<ServiceDto[]> {
    let allServices = await this.readCache<ServiceDto[]>(SERVICES_ALL_CACHE_KEY);
    if (!allServices) {
      allServices = await this.deps.repo.listActiveServices();
      await this.writeCache(SERVICES_ALL_CACHE_KEY, allServices);
    }
    return categorySlug
      ? allServices.filter((srv) => srv.categorySlug === categorySlug)
      : allServices;
  }

  async getService(idOrSlug: string): Promise<ServiceDto> {
    const srv = await this.deps.repo.findServiceByIdOrSlug(idOrSlug);
    if (!srv || !srv.isActive) {
      throw new NotFoundError('Catalog service not found');
    }
    return srv;
  }

  async getPinCoverage(pincode: string): Promise<PinCoverageSummaryDto> {
    return this.deps.repo.getPinCoverageSummary(pincode);
  }

  async listPublicTechnicians(pincode?: string): Promise<PublicTechnicianProfileDto[]> {
    return this.deps.repo.listPublicApprovedTechnicians(pincode);
  }

  async getPublicTechnician(codeOrId: string): Promise<PublicTechnicianProfileDto> {
    const tech = await this.deps.repo.findPublicApprovedTechnician(codeOrId);
    if (!tech) {
      throw new NotFoundError('Verified public technician profile not found');
    }
    return tech;
  }

  private assertPlatformAdmin(actor: ActorContext): void {
    if (!actor.roles.includes('ADMIN') && !actor.roles.includes('SUPER_ADMIN')) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Platform admin privileges required');
    }
  }

  async createCategory(
    actor: ActorContext,
    input: CreateServiceCategoryRequest,
  ): Promise<ServiceCategoryDto> {
    this.assertPlatformAdmin(actor);
    try {
      const created = await this.deps.repo.createCategory(input);
      await this.invalidateCatalogueCache();
      return created;
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictError('CONFLICT', 'Category code or slug already exists');
      }
      throw err;
    }
  }

  async updateCategory(
    actor: ActorContext,
    categoryId: string,
    input: UpdateServiceCategoryRequest,
  ): Promise<ServiceCategoryDto> {
    this.assertPlatformAdmin(actor);
    const updated = await this.deps.repo.updateCategory(categoryId, input);
    if (!updated) {
      throw new NotFoundError('Service category not found');
    }
    await this.invalidateCatalogueCache();
    return updated;
  }

  async createService(actor: ActorContext, input: CreateServiceRequest): Promise<ServiceDto> {
    this.assertPlatformAdmin(actor);
    const pricing = validateServicePricingRules({
      defaultVisitFee: input.defaultVisitFee,
      minEstimateInr: input.minEstimateInr,
      maxEstimateInr: input.maxEstimateInr,
    });

    try {
      const createdId = await this.deps.repo.runInTx((tx) =>
        this.deps.repo.createService(tx, {
          ...input,
          defaultVisitFee: pricing.defaultVisitFee,
          minEstimateInr: pricing.minEstimateInr,
          maxEstimateInr: pricing.maxEstimateInr,
        }),
      );
      const created = await this.deps.repo.findServiceByIdOrSlug(createdId);
      if (!created) throw new NotFoundError('Created service not found');
      await this.invalidateCatalogueCache();
      return created;
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictError('CONFLICT', 'Service code or slug already exists');
      }
      throw err;
    }
  }

  async updateService(
    actor: ActorContext,
    serviceId: string,
    input: UpdateServiceRequest,
  ): Promise<ServiceDto> {
    this.assertPlatformAdmin(actor);
    const existing = await this.deps.repo.findServiceByIdOrSlug(serviceId);
    if (!existing) {
      throw new NotFoundError('Service not found');
    }

    const pricing = validateServicePricingRules({
      defaultVisitFee: input.defaultVisitFee ?? existing.defaultVisitFee,
      minEstimateInr: input.minEstimateInr ?? existing.minEstimateInr,
      maxEstimateInr: input.maxEstimateInr ?? existing.maxEstimateInr,
    });

    const updated = await this.deps.repo.updateService(serviceId, {
      ...input,
      defaultVisitFee: pricing.defaultVisitFee,
      minEstimateInr: pricing.minEstimateInr,
      maxEstimateInr: pricing.maxEstimateInr,
    });
    if (!updated) {
      throw new NotFoundError('Service not found');
    }
    await this.invalidateCatalogueCache();
    return updated;
  }

  private async assertOrgManagerAccess(actor: ActorContext, orgId: string): Promise<void> {
    const check = await this.deps.organizationsFacade.isOrgManager(actor.userId, orgId);
    if (check === 'NOT_FOUND') {
      throw new NotFoundError('Organization was not found');
    }
    if (check === 'FORBIDDEN') {
      throw new ForbiddenError(
        'TENANT_SCOPE_VIOLATION',
        'Access denied: organization services require OWNER or MANAGER membership',
      );
    }
  }

  async listOrganizationServices(
    actor: ActorContext,
    orgId: string,
  ): Promise<ProviderServiceOfferingDto[]> {
    await this.assertOrgManagerAccess(actor, orgId);
    return this.deps.repo.listProviderOfferings(orgId);
  }

  async upsertOrganizationService(
    actor: ActorContext,
    orgId: string,
    input: UpsertProviderServiceRequest,
  ): Promise<ProviderServiceOfferingDto> {
    await this.assertOrgManagerAccess(actor, orgId);

    const service = await this.deps.repo.findServiceByIdOrSlug(input.serviceId);
    if (!service || !service.isActive) {
      throw new NotFoundError('Active catalog service not found');
    }

    const pricing = validateProviderOfferingPricing({
      servicePricingModel: service.pricingModel,
      offeringPricingType: input.pricingType,
      visitFeeInr: input.visitFeeInr,
      basePriceInr: input.basePriceInr,
      serviceMinEstimateInr: service.minEstimateInr,
      serviceMaxEstimateInr: service.maxEstimateInr,
    });

    return this.deps.repo.upsertProviderOffering({
      organizationId: orgId,
      serviceId: input.serviceId,
      pricingType: input.pricingType,
      visitFeeInr: pricing.visitFeeInr,
      basePriceInr: pricing.basePriceInr,
      warrantyDays: input.warrantyDays,
      isActive: input.isActive,
    });
  }
}

function isUniqueViolation(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const record = err as { code?: unknown; cause?: { code?: unknown } };
  return record.code === '23505' || record.cause?.code === '23505';
}
