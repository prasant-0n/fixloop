import type { Request, Response } from 'express';
import type {
  CreateServiceCategoryRequest,
  CreateServiceRequest,
  UpdateServiceCategoryRequest,
  UpdateServiceRequest,
  UpsertProviderServiceRequest,
} from '@fixloop/contracts';
import { getActorContext } from '../../shared/auth/auth.middleware.js';
import { sendSuccess } from '../../shared/http/response.js';
import type { CatalogueService } from './catalogue.service.js';

export class CatalogueController {
  constructor(private readonly service: CatalogueService) {}

  listCategories = async (_req: Request, res: Response): Promise<void> => {
    const categories = await this.service.listCategories();
    sendSuccess(res, 200, 'Service categories retrieved.', { categories });
  };

  listServices = async (req: Request, res: Response): Promise<void> => {
    const categorySlug =
      typeof req.query.categorySlug === 'string' && req.query.categorySlug.trim().length > 0
        ? req.query.categorySlug.trim()
        : undefined;
    const services = await this.service.listServices(categorySlug);
    sendSuccess(res, 200, 'Services retrieved.', { services });
  };

  getService = async (req: Request, res: Response): Promise<void> => {
    const serviceId = req.params.serviceId as string;
    const service = await this.service.getService(serviceId);
    sendSuccess(res, 200, 'Service details retrieved.', service);
  };

  getPinCoverage = async (req: Request, res: Response): Promise<void> => {
    const pincode = req.params.pincode as string;
    const summary = await this.service.getPinCoverage(pincode);
    sendSuccess(res, 200, 'PIN coverage validated.', summary);
  };

  listPublicTechnicians = async (req: Request, res: Response): Promise<void> => {
    const pincode =
      typeof req.query.pincode === 'string' && /^[1-9][0-9]{5}$/.test(req.query.pincode)
        ? req.query.pincode
        : undefined;
    const technicians = await this.service.listPublicTechnicians(pincode);
    sendSuccess(res, 200, 'Verified technicians retrieved.', { technicians });
  };

  getPublicTechnician = async (req: Request, res: Response): Promise<void> => {
    const codeOrId = req.params.codeOrId as string;
    const profile = await this.service.getPublicTechnician(codeOrId);
    sendSuccess(res, 200, 'Public technician profile retrieved.', profile);
  };

  createCategory = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const created = await this.service.createCategory(
      actor,
      req.body as CreateServiceCategoryRequest,
    );
    sendSuccess(res, 201, 'Service category created.', created);
  };

  updateCategory = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const categoryId = req.params.categoryId as string;
    const updated = await this.service.updateCategory(
      actor,
      categoryId,
      req.body as UpdateServiceCategoryRequest,
    );
    sendSuccess(res, 200, 'Service category updated.', updated);
  };

  createService = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const created = await this.service.createService(actor, req.body as CreateServiceRequest);
    sendSuccess(res, 201, 'Service created.', created);
  };

  updateService = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const serviceId = req.params.serviceId as string;
    const updated = await this.service.updateService(
      actor,
      serviceId,
      req.body as UpdateServiceRequest,
    );
    sendSuccess(res, 200, 'Service updated.', updated);
  };

  listOrganizationServices = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const orgId = req.params.orgId as string;
    const offerings = await this.service.listOrganizationServices(actor, orgId);
    sendSuccess(res, 200, 'Organization service offerings retrieved.', { offerings });
  };

  upsertOrganizationService = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const orgId = req.params.orgId as string;
    const offering = await this.service.upsertOrganizationService(
      actor,
      orgId,
      req.body as UpsertProviderServiceRequest,
    );
    sendSuccess(res, 200, 'Organization service offering saved.', offering);
  };
}
