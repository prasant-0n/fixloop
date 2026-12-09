import { Decimal } from 'decimal.js';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type {
  CreateServiceCategoryRequest,
  CreateServiceRequest,
  PinCoverageSummaryDto,
  PricingModel,
  ProviderPricingType,
  ProviderServiceOfferingDto,
  PublicTechnicianProfileDto,
  ServiceCategoryDto,
  ServiceDto,
  UpdateServiceCategoryRequest,
  UpdateServiceRequest,
} from '@fixloop/contracts';
import type { Database } from '../../shared/db/client.js';
import {
  organizations,
  providerServiceAreas,
  providerServices,
  serviceCategories,
  serviceSkills,
  services,
  systemPolicies,
  technicianProfiles,
  technicianServiceAreas,
  technicianSkills,
} from '../../shared/db/schema/index.js';

export type CatalogueDbTx = Parameters<Parameters<Database['transaction']>[0]>[0];

export class CatalogueRepository {
  constructor(private readonly db: Database) {}

  async runInTx<T>(fn: (tx: CatalogueDbTx) => Promise<T>): Promise<T> {
    return this.db.transaction(fn);
  }

  async listActiveCategories(): Promise<ServiceCategoryDto[]> {
    const cats = await this.db
      .select()
      .from(serviceCategories)
      .where(eq(serviceCategories.isActive, true))
      .orderBy(asc(serviceCategories.sortOrder), asc(serviceCategories.name));

    const activeServices = await this.db
      .select({
        categoryId: services.categoryId,
        defaultVisitFee: services.defaultVisitFee,
        medianSlaMinutes: services.medianSlaMinutes,
      })
      .from(services)
      .where(eq(services.isActive, true));

    const stats = new Map<string, { minVisitFee: Decimal; minSla: number; count: number }>();
    for (const s of activeServices) {
      const fee = new Decimal(s.defaultVisitFee);
      const curr = stats.get(s.categoryId);
      if (!curr) {
        stats.set(s.categoryId, { minVisitFee: fee, minSla: s.medianSlaMinutes, count: 1 });
      } else {
        curr.minVisitFee = Decimal.min(curr.minVisitFee, fee);
        curr.minSla = Math.min(curr.minSla, s.medianSlaMinutes);
        curr.count += 1;
      }
    }

    return cats.map((c) => {
      const st = stats.get(c.id);
      return {
        id: c.id,
        code: c.code,
        slug: c.slug,
        name: c.name,
        description: c.description,
        sortOrder: c.sortOrder,
        isActive: c.isActive,
        minVisitFeeInr: st ? st.minVisitFee.toFixed(2) : null,
        medianSlaMinutes: st ? st.minSla : null,
        serviceCount: st ? st.count : 0,
      };
    });
  }

  async listActiveServices(categorySlug?: string): Promise<ServiceDto[]> {
    const rows = await this.db
      .select({
        service: services,
        categorySlug: serviceCategories.slug,
        categoryName: serviceCategories.name,
      })
      .from(services)
      .innerJoin(serviceCategories, eq(services.categoryId, serviceCategories.id))
      .where(
        and(
          eq(services.isActive, true),
          eq(serviceCategories.isActive, true),
          ...(categorySlug ? [eq(serviceCategories.slug, categorySlug)] : []),
        ),
      )
      .orderBy(asc(serviceCategories.sortOrder), asc(services.code));

    if (rows.length === 0) return [];

    const serviceIds = rows.map((r) => r.service.id);
    const skillRows = await this.db
      .select()
      .from(serviceSkills)
      .where(inArray(serviceSkills.serviceId, serviceIds));

    const skillMap = new Map<string, Array<{ skillKey: string; skillName: string }>>();
    for (const sk of skillRows) {
      if (!skillMap.has(sk.serviceId)) skillMap.set(sk.serviceId, []);
      skillMap.get(sk.serviceId)!.push({ skillKey: sk.skillKey, skillName: sk.skillName });
    }

    return rows.map((r) => ({
      id: r.service.id,
      categoryId: r.service.categoryId,
      categorySlug: r.categorySlug,
      categoryName: r.categoryName,
      code: r.service.code,
      slug: r.service.slug,
      name: r.service.name,
      description: r.service.description,
      pricingModel: r.service.pricingModel as PricingModel,
      currency: 'INR',
      defaultVisitFee: r.service.defaultVisitFee,
      minEstimateInr: r.service.minEstimateInr,
      maxEstimateInr: r.service.maxEstimateInr,
      medianSlaMinutes: r.service.medianSlaMinutes,
      defaultWarrantyDays: r.service.defaultWarrantyDays,
      requiredSkills: skillMap.get(r.service.id) ?? [],
      isActive: r.service.isActive,
    }));
  }

  async findServiceByIdOrSlug(idOrSlug: string): Promise<ServiceDto | null> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
    const [row] = await this.db
      .select({
        service: services,
        categorySlug: serviceCategories.slug,
        categoryName: serviceCategories.name,
      })
      .from(services)
      .innerJoin(serviceCategories, eq(services.categoryId, serviceCategories.id))
      .where(isUuid ? eq(services.id, idOrSlug) : eq(services.slug, idOrSlug))
      .limit(1);

    if (!row) return null;

    const skills = await this.db
      .select({ skillKey: serviceSkills.skillKey, skillName: serviceSkills.skillName })
      .from(serviceSkills)
      .where(eq(serviceSkills.serviceId, row.service.id));

    return {
      id: row.service.id,
      categoryId: row.service.categoryId,
      categorySlug: row.categorySlug,
      categoryName: row.categoryName,
      code: row.service.code,
      slug: row.service.slug,
      name: row.service.name,
      description: row.service.description,
      pricingModel: row.service.pricingModel as PricingModel,
      currency: 'INR',
      defaultVisitFee: row.service.defaultVisitFee,
      minEstimateInr: row.service.minEstimateInr,
      maxEstimateInr: row.service.maxEstimateInr,
      medianSlaMinutes: row.service.medianSlaMinutes,
      defaultWarrantyDays: row.service.defaultWarrantyDays,
      requiredSkills: skills,
      isActive: row.service.isActive,
    };
  }

  async createCategory(input: CreateServiceCategoryRequest): Promise<ServiceCategoryDto> {
    const [created] = await this.db
      .insert(serviceCategories)
      .values({
        code: input.code,
        slug: input.slug,
        name: input.name,
        description: input.description,
        sortOrder: input.sortOrder,
      })
      .returning();

    if (!created) throw new Error('Failed to create category');
    return {
      id: created.id,
      code: created.code,
      slug: created.slug,
      name: created.name,
      description: created.description,
      sortOrder: created.sortOrder,
      isActive: created.isActive,
      minVisitFeeInr: null,
      medianSlaMinutes: null,
      serviceCount: 0,
    };
  }

  async updateCategory(
    categoryId: string,
    input: UpdateServiceCategoryRequest,
  ): Promise<ServiceCategoryDto | null> {
    const [updated] = await this.db
      .update(serviceCategories)
      .set({
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedAt: new Date(),
      })
      .where(eq(serviceCategories.id, categoryId))
      .returning();

    if (!updated) return null;
    const list = await this.listActiveCategories();
    return (
      list.find((c) => c.id === updated.id) ?? {
        id: updated.id,
        code: updated.code,
        slug: updated.slug,
        name: updated.name,
        description: updated.description,
        sortOrder: updated.sortOrder,
        isActive: updated.isActive,
        minVisitFeeInr: null,
        medianSlaMinutes: null,
        serviceCount: 0,
      }
    );
  }

  async createService(
    tx: CatalogueDbTx,
    input: CreateServiceRequest & {
      defaultVisitFee: string;
      minEstimateInr: string;
      maxEstimateInr: string;
    },
  ): Promise<string> {
    const [created] = await tx
      .insert(services)
      .values({
        categoryId: input.categoryId,
        code: input.code,
        slug: input.slug,
        name: input.name,
        description: input.description,
        pricingModel: input.pricingModel,
        currency: 'INR',
        defaultVisitFee: input.defaultVisitFee,
        minEstimateInr: input.minEstimateInr,
        maxEstimateInr: input.maxEstimateInr,
        medianSlaMinutes: input.medianSlaMinutes,
        defaultWarrantyDays: input.defaultWarrantyDays,
        isActive: true,
      })
      .returning();

    if (!created) throw new Error('Failed to create service');

    await tx.insert(serviceSkills).values({
      serviceId: created.id,
      skillKey: input.skillKey,
      skillName: input.skillName,
    });

    return created.id;
  }

  async updateService(
    serviceId: string,
    input: UpdateServiceRequest & {
      defaultVisitFee?: string;
      minEstimateInr?: string;
      maxEstimateInr?: string;
    },
  ): Promise<ServiceDto | null> {
    const [updated] = await this.db
      .update(services)
      .set({
        ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.pricingModel !== undefined ? { pricingModel: input.pricingModel } : {}),
        ...(input.defaultVisitFee !== undefined ? { defaultVisitFee: input.defaultVisitFee } : {}),
        ...(input.minEstimateInr !== undefined ? { minEstimateInr: input.minEstimateInr } : {}),
        ...(input.maxEstimateInr !== undefined ? { maxEstimateInr: input.maxEstimateInr } : {}),
        ...(input.medianSlaMinutes !== undefined
          ? { medianSlaMinutes: input.medianSlaMinutes }
          : {}),
        ...(input.defaultWarrantyDays !== undefined
          ? { defaultWarrantyDays: input.defaultWarrantyDays }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedAt: new Date(),
      })
      .where(eq(services.id, serviceId))
      .returning();

    if (!updated) return null;
    return this.findServiceByIdOrSlug(updated.id);
  }

  async listProviderOfferings(organizationId: string): Promise<ProviderServiceOfferingDto[]> {
    const rows = await this.db
      .select({
        offering: providerServices,
        serviceCode: services.code,
        serviceName: services.name,
        categorySlug: serviceCategories.slug,
        categoryName: serviceCategories.name,
      })
      .from(providerServices)
      .innerJoin(services, eq(providerServices.serviceId, services.id))
      .innerJoin(serviceCategories, eq(services.categoryId, serviceCategories.id))
      .where(eq(providerServices.organizationId, organizationId))
      .orderBy(asc(services.code));

    return rows.map((r) => ({
      id: r.offering.id,
      organizationId: r.offering.organizationId,
      serviceId: r.offering.serviceId,
      serviceCode: r.serviceCode,
      serviceName: r.serviceName,
      categorySlug: r.categorySlug,
      categoryName: r.categoryName,
      pricingType: r.offering.pricingType as ProviderPricingType,
      currency: 'INR',
      visitFeeInr: r.offering.visitFeeInr,
      basePriceInr: r.offering.basePriceInr,
      warrantyDays: r.offering.warrantyDays,
      isActive: r.offering.isActive,
    }));
  }

  async upsertProviderOffering(params: {
    organizationId: string;
    serviceId: string;
    pricingType: ProviderPricingType;
    visitFeeInr: string;
    basePriceInr: string | null;
    warrantyDays: number;
    isActive: boolean;
  }): Promise<ProviderServiceOfferingDto> {
    await this.db
      .insert(providerServices)
      .values({
        organizationId: params.organizationId,
        serviceId: params.serviceId,
        pricingType: params.pricingType,
        currency: 'INR',
        visitFeeInr: params.visitFeeInr,
        basePriceInr: params.basePriceInr,
        warrantyDays: params.warrantyDays,
        isActive: params.isActive,
      })
      .onConflictDoUpdate({
        target: [providerServices.organizationId, providerServices.serviceId],
        set: {
          pricingType: params.pricingType,
          visitFeeInr: params.visitFeeInr,
          basePriceInr: params.basePriceInr,
          warrantyDays: params.warrantyDays,
          isActive: params.isActive,
          updatedAt: new Date(),
        },
      });

    const list = await this.listProviderOfferings(params.organizationId);
    const match = list.find((item) => item.serviceId === params.serviceId);
    if (!match) throw new Error('Failed to load saved provider offering');
    return match;
  }

  async getPinCoverageSummary(pincode: string): Promise<PinCoverageSummaryDto> {
    const [techRows, orgRows] = await Promise.all([
      this.db
        .select({
          technicianId: technicianProfiles.id,
          primaryCity: technicianProfiles.primaryCity,
        })
        .from(technicianServiceAreas)
        .innerJoin(
          technicianProfiles,
          eq(technicianServiceAreas.technicianId, technicianProfiles.id),
        )
        .where(
          and(
            eq(technicianServiceAreas.pincode, pincode),
            eq(technicianServiceAreas.serviceAreaStatus, 'ACTIVE'),
            eq(technicianProfiles.kycStatus, 'APPROVED'),
          ),
        ),
      this.db
        .select({
          organizationId: organizations.id,
          city: providerServiceAreas.city,
        })
        .from(providerServiceAreas)
        .innerJoin(organizations, eq(providerServiceAreas.organizationId, organizations.id))
        .where(
          and(
            eq(providerServiceAreas.pincode, pincode),
            eq(providerServiceAreas.isActive, true),
            eq(organizations.kycStatus, 'APPROVED'),
            eq(organizations.isActive, true),
          ),
        ),
    ]);

    const techIds = Array.from(new Set(techRows.map((t) => t.technicianId)));
    const orgIds = Array.from(new Set(orgRows.map((o) => o.organizationId)));

    const skillKeySet = new Set<string>();
    const offeredCategorySlugs = new Set<string>();

    if (techIds.length > 0) {
      const skills = await this.db
        .select({ skillKey: technicianSkills.skillKey })
        .from(technicianSkills)
        .where(inArray(technicianSkills.technicianId, techIds));
      for (const s of skills) skillKeySet.add(s.skillKey);
    }

    if (orgIds.length > 0) {
      const offerings = await this.db
        .select({ categorySlug: serviceCategories.slug })
        .from(providerServices)
        .innerJoin(services, eq(providerServices.serviceId, services.id))
        .innerJoin(serviceCategories, eq(services.categoryId, serviceCategories.id))
        .where(
          and(
            inArray(providerServices.organizationId, orgIds),
            eq(providerServices.isActive, true),
            eq(services.isActive, true),
          ),
        );
      for (const o of offerings) offeredCategorySlugs.add(o.categorySlug);
    }

    const activeCategories = await this.listActiveCategories();
    const skillRows = await this.db
      .select({
        skillKey: serviceSkills.skillKey,
        categorySlug: serviceCategories.slug,
      })
      .from(serviceSkills)
      .innerJoin(services, eq(serviceSkills.serviceId, services.id))
      .innerJoin(serviceCategories, eq(services.categoryId, serviceCategories.id))
      .where(eq(services.isActive, true));

    const matchedCategorySlugs = new Set(offeredCategorySlugs);
    for (const sr of skillRows) {
      if (skillKeySet.has(sr.skillKey)) {
        matchedCategorySlugs.add(sr.categorySlug);
      }
    }

    const availableCategories = activeCategories
      .filter((cat) => matchedCategorySlugs.has(cat.slug))
      .map((cat) => ({
        slug: cat.slug,
        code: cat.code,
        name: cat.name,
        minVisitFeeInr: cat.minVisitFeeInr,
        medianSlaMinutes: cat.medianSlaMinutes,
      }));

    const city = orgRows[0]?.city ?? techRows[0]?.primaryCity ?? null;
    const isServiceable = techIds.length > 0 || orgIds.length > 0;

    return {
      pincode,
      isServiceable,
      city,
      verifiedTechniciansCount: techIds.length,
      verifiedOrganizationsCount: orgIds.length,
      availableCategories,
    };
  }

  async listPublicApprovedTechnicians(pincode?: string): Promise<PublicTechnicianProfileDto[]> {
    const approvedRows = await this.db
      .select({
        id: technicianProfiles.id,
        code: technicianProfiles.code,
        displayName: technicianProfiles.displayName,
        headline: technicianProfiles.headline,
        yearsExperience: technicianProfiles.yearsExperience,
        primaryCity: technicianProfiles.primaryCity,
        isAvailableForDispatch: technicianProfiles.isAvailableForDispatch,
        orgCode: organizations.code,
        orgName: organizations.legalName,
      })
      .from(technicianProfiles)
      .leftJoin(organizations, eq(technicianProfiles.primaryOrganizationId, organizations.id))
      .where(eq(technicianProfiles.kycStatus, 'APPROVED'))
      .orderBy(asc(technicianProfiles.code));

    if (approvedRows.length === 0) return [];

    const techIds = approvedRows.map((r) => r.id);
    const [skillRows, areaRows, policyRow] = await Promise.all([
      this.db
        .select({
          technicianId: technicianSkills.technicianId,
          skillKey: technicianSkills.skillKey,
          skillName: technicianSkills.skillName,
        })
        .from(technicianSkills)
        .where(inArray(technicianSkills.technicianId, techIds)),
      this.db
        .select({
          technicianId: technicianServiceAreas.technicianId,
          pincode: technicianServiceAreas.pincode,
        })
        .from(technicianServiceAreas)
        .where(
          and(
            inArray(technicianServiceAreas.technicianId, techIds),
            eq(technicianServiceAreas.serviceAreaStatus, 'ACTIVE'),
          ),
        ),
      this.db
        .select({ rules: systemPolicies.rules })
        .from(systemPolicies)
        .where(
          and(
            eq(systemPolicies.policyKey, 'WARRANTY_STANDARD'),
            eq(systemPolicies.isCurrent, true),
          ),
        )
        .limit(1),
    ]);

    const warrantyDays = Number((policyRow[0]?.rules?.defaultDays as number | undefined) ?? 30);

    const skillsMap = new Map<string, Array<{ skillKey: string; skillName: string }>>();
    for (const sk of skillRows) {
      if (!skillsMap.has(sk.technicianId)) skillsMap.set(sk.technicianId, []);
      skillsMap.get(sk.technicianId)!.push({ skillKey: sk.skillKey, skillName: sk.skillName });
    }

    const areasMap = new Map<string, string[]>();
    for (const ar of areaRows) {
      if (!areasMap.has(ar.technicianId)) areasMap.set(ar.technicianId, []);
      areasMap.get(ar.technicianId)!.push(ar.pincode);
    }

    return approvedRows
      .filter((r) => !pincode || (areasMap.get(r.id) ?? []).includes(pincode))
      .map((r): PublicTechnicianProfileDto => ({
        code: r.code,
        displayName: r.displayName,
        headline: r.headline,
        yearsExperience: r.yearsExperience,
        primaryCity: r.primaryCity,
        organizationCode: r.orgCode ?? null,
        organizationName: r.orgName ?? null,
        kycStatus: 'APPROVED',
        skills: skillsMap.get(r.id) ?? [],
        servicePincodes: areasMap.get(r.id) ?? [],
        defaultWarrantyDays: warrantyDays,
        isAvailableForDispatch: r.isAvailableForDispatch,
      }));
  }

  async findPublicApprovedTechnician(codeOrId: string): Promise<PublicTechnicianProfileDto | null> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(codeOrId);
    const [row] = await this.db
      .select({
        id: technicianProfiles.id,
        code: technicianProfiles.code,
        displayName: technicianProfiles.displayName,
        headline: technicianProfiles.headline,
        yearsExperience: technicianProfiles.yearsExperience,
        primaryCity: technicianProfiles.primaryCity,
        isAvailableForDispatch: technicianProfiles.isAvailableForDispatch,
        orgCode: organizations.code,
        orgName: organizations.legalName,
      })
      .from(technicianProfiles)
      .leftJoin(organizations, eq(technicianProfiles.primaryOrganizationId, organizations.id))
      .where(
        and(
          eq(technicianProfiles.kycStatus, 'APPROVED'),
          isUuid
            ? eq(technicianProfiles.id, codeOrId)
            : eq(technicianProfiles.code, codeOrId.toUpperCase()),
        ),
      )
      .limit(1);

    if (!row) return null;

    const [skills, areas, policyRow] = await Promise.all([
      this.db
        .select({ skillKey: technicianSkills.skillKey, skillName: technicianSkills.skillName })
        .from(technicianSkills)
        .where(eq(technicianSkills.technicianId, row.id)),
      this.db
        .select({ pincode: technicianServiceAreas.pincode })
        .from(technicianServiceAreas)
        .where(
          and(
            eq(technicianServiceAreas.technicianId, row.id),
            eq(technicianServiceAreas.serviceAreaStatus, 'ACTIVE'),
          ),
        ),
      this.db
        .select({ rules: systemPolicies.rules })
        .from(systemPolicies)
        .where(
          and(
            eq(systemPolicies.policyKey, 'WARRANTY_STANDARD'),
            eq(systemPolicies.isCurrent, true),
          ),
        )
        .limit(1),
    ]);

    const warrantyDays = Number((policyRow[0]?.rules?.defaultDays as number | undefined) ?? 30);

    return {
      code: row.code,
      displayName: row.displayName,
      headline: row.headline,
      yearsExperience: row.yearsExperience,
      primaryCity: row.primaryCity,
      organizationCode: row.orgCode ?? null,
      organizationName: row.orgName ?? null,
      kycStatus: 'APPROVED',
      skills,
      servicePincodes: areas.map((a) => a.pincode),
      defaultWarrantyDays: warrantyDays,
      isAvailableForDispatch: row.isAvailableForDispatch,
    };
  }
}
