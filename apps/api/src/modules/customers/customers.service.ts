import type {
  CreateAddressRequest,
  CustomerProfileDto,
  UpdateAddressRequest,
  UpdateCustomerProfileRequest,
  UserAddressDto,
} from '@fixloop/contracts';
import { NotFoundError } from '@fixloop/shared-kernel';
import type { ActorContext } from '../../shared/auth/auth.middleware.js';
import type { CustomersRepository } from './customers.repository.js';

export class CustomersService {
  constructor(private readonly repo: CustomersRepository) {}

  async getProfile(actor: ActorContext): Promise<CustomerProfileDto> {
    const profile = await this.repo.getProfile(actor.userId);
    if (!profile) {
      throw new NotFoundError('Customer profile not found');
    }
    return profile;
  }

  async updateProfile(
    actor: ActorContext,
    input: UpdateCustomerProfileRequest,
  ): Promise<CustomerProfileDto> {
    const updated = await this.repo.updateProfile(actor.userId, input);
    if (!updated) {
      throw new NotFoundError('Customer profile not found');
    }
    return updated;
  }

  async listAddresses(actor: ActorContext): Promise<UserAddressDto[]> {
    return this.repo.listAddresses(actor.userId);
  }

  async createAddress(actor: ActorContext, input: CreateAddressRequest): Promise<UserAddressDto> {
    return this.repo.runInTx((tx) => this.repo.createAddress(tx, actor.userId, input));
  }

  async updateAddress(
    actor: ActorContext,
    addressId: string,
    input: UpdateAddressRequest,
  ): Promise<UserAddressDto> {
    const updated = await this.repo.runInTx((tx) =>
      this.repo.updateAddress(tx, actor.userId, addressId, input),
    );
    if (!updated) {
      throw new NotFoundError('Service address not found');
    }
    return updated;
  }

  async deleteAddress(actor: ActorContext, addressId: string): Promise<void> {
    const deleted = await this.repo.deleteAddress(actor.userId, addressId);
    if (!deleted) {
      throw new NotFoundError('Service address not found');
    }
  }
}
