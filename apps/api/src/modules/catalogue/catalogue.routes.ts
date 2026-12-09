import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import {
  CreateServiceCategoryRequestSchema,
  CreateServiceRequestSchema,
  PincodeSchema,
  UpdateServiceCategoryRequestSchema,
  UpdateServiceRequestSchema,
  UpsertProviderServiceRequestSchema,
} from '@fixloop/contracts';
import { validateBody, validateParams } from '../../shared/http/validate.js';
import type { CatalogueController } from './catalogue.controller.js';

const pincodeParamSchema = z.object({ pincode: PincodeSchema });
const uuidIdParamSchema = (key: 'categoryId' | 'serviceId' | 'orgId') =>
  z.object({ [key]: z.string().uuid() });

export function createCatalogueRouters(params: {
  controller: CatalogueController;
  authenticate: RequestHandler;
}): {
  publicCatalogueRouter: Router;
  adminCategoriesRouter: Router;
  adminServicesRouter: Router;
  orgServicesRouter: Router;
} {
  const { controller, authenticate } = params;

  const publicCatalogueRouter = Router();
  publicCatalogueRouter.get('/service-categories', controller.listCategories);
  publicCatalogueRouter.get('/services', controller.listServices);
  publicCatalogueRouter.get('/services/:serviceId', controller.getService);
  publicCatalogueRouter.get(
    '/coverage/:pincode',
    validateParams(pincodeParamSchema),
    controller.getPinCoverage,
  );
  publicCatalogueRouter.get('/public/technicians', controller.listPublicTechnicians);
  publicCatalogueRouter.get('/public/technicians/:codeOrId', controller.getPublicTechnician);

  const adminCategoriesRouter = Router();
  adminCategoriesRouter.use(authenticate);
  adminCategoriesRouter.post(
    '/',
    validateBody(CreateServiceCategoryRequestSchema),
    controller.createCategory,
  );
  adminCategoriesRouter.patch(
    '/:categoryId',
    validateParams(uuidIdParamSchema('categoryId')),
    validateBody(UpdateServiceCategoryRequestSchema),
    controller.updateCategory,
  );

  const adminServicesRouter = Router();
  adminServicesRouter.use(authenticate);
  adminServicesRouter.post('/', validateBody(CreateServiceRequestSchema), controller.createService);
  adminServicesRouter.patch(
    '/:serviceId',
    validateParams(uuidIdParamSchema('serviceId')),
    validateBody(UpdateServiceRequestSchema),
    controller.updateService,
  );

  const orgServicesRouter = Router();
  orgServicesRouter.get(
    '/:orgId/services',
    authenticate,
    validateParams(uuidIdParamSchema('orgId')),
    controller.listOrganizationServices,
  );
  orgServicesRouter.put(
    '/:orgId/services',
    authenticate,
    validateParams(uuidIdParamSchema('orgId')),
    validateBody(UpsertProviderServiceRequestSchema),
    controller.upsertOrganizationService,
  );

  return {
    publicCatalogueRouter,
    adminCategoriesRouter,
    adminServicesRouter,
    orgServicesRouter,
  };
}
