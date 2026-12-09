import type { UserAddressDto } from '@fixloop/contracts';
import type { CustomersRepository } from './customers.repository.js';

export class CustomersFacade {
  constructor(private readonly repo: CustomersRepository) {}

  async getOwnedAddress(userId: string, addressId: string): Promise<UserAddressDto | null> {
    return this.repo.findOwnedAddress(userId, addressId);
  }
}
