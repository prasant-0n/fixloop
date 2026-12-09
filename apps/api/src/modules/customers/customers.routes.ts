import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import {
  CreateAddressRequestSchema,
  UpdateAddressRequestSchema,
  UpdateCustomerProfileRequestSchema,
} from '@fixloop/contracts';
import { validateBody, validateParams } from '../../shared/http/validate.js';
import type { CustomersController } from './customers.controller.js';

const addressIdParamSchema = z.object({
  addressId: z.string().uuid(),
});

export function createCustomersRouter(
  controller: CustomersController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/profile', controller.getProfile);
  router.patch(
    '/profile',
    validateBody(UpdateCustomerProfileRequestSchema),
    controller.updateProfile,
  );
  router.get('/addresses', controller.listAddresses);
  router.post('/addresses', validateBody(CreateAddressRequestSchema), controller.createAddress);
  router.patch(
    '/addresses/:addressId',
    validateParams(addressIdParamSchema),
    validateBody(UpdateAddressRequestSchema),
    controller.updateAddress,
  );
  router.delete(
    '/addresses/:addressId',
    validateParams(addressIdParamSchema),
    controller.deleteAddress,
  );

  return router;
}
