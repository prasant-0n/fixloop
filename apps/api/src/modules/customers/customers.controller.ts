import type { Request, Response } from 'express';
import type {
  CreateAddressRequest,
  UpdateAddressRequest,
  UpdateCustomerProfileRequest,
} from '@fixloop/contracts';
import { getActorContext } from '../../shared/auth/auth.middleware.js';
import { sendSuccess } from '../../shared/http/response.js';
import type { CustomersService } from './customers.service.js';

export class CustomersController {
  constructor(private readonly service: CustomersService) {}

  getProfile = async (_req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const profile = await this.service.getProfile(actor);
    sendSuccess(res, 200, 'Customer profile retrieved.', profile);
  };

  updateProfile = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const profile = await this.service.updateProfile(
      actor,
      req.body as UpdateCustomerProfileRequest,
    );
    sendSuccess(res, 200, 'Customer profile updated.', profile);
  };

  listAddresses = async (_req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const addresses = await this.service.listAddresses(actor);
    sendSuccess(res, 200, 'Customer addresses retrieved.', { addresses });
  };

  createAddress = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const address = await this.service.createAddress(actor, req.body as CreateAddressRequest);
    sendSuccess(res, 201, 'Service address saved.', address);
  };

  updateAddress = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const addressId = req.params.addressId as string;
    const address = await this.service.updateAddress(
      actor,
      addressId,
      req.body as UpdateAddressRequest,
    );
    sendSuccess(res, 200, 'Service address updated.', address);
  };

  deleteAddress = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const addressId = req.params.addressId as string;
    await this.service.deleteAddress(actor, addressId);
    sendSuccess(res, 200, 'Service address deleted.', { acknowledged: true });
  };
}
