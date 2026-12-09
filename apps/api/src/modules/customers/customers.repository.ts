import { and, desc, eq } from 'drizzle-orm';
import type {
  CreateAddressRequest,
  CustomerProfileDto,
  UpdateAddressRequest,
  UpdateCustomerProfileRequest,
  UserAddressDto,
} from '@fixloop/contracts';
import type { Database } from '../../shared/db/client.js';
import { userAddresses, userProfiles, users } from '../../shared/db/schema/index.js';

export type CustomerDbTx = Parameters<Parameters<Database['transaction']>[0]>[0];

function toAddressDto(row: typeof userAddresses.$inferSelect): UserAddressDto {
  return {
    id: row.id,
    userId: row.userId,
    label: row.label,
    streetLine1: row.streetLine1,
    landmark: row.landmark,
    city: row.city,
    state: row.state,
    pincode: row.pincode,
    isDefault: row.isDefault,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class CustomersRepository {
  constructor(private readonly db: Database) {}

  async runInTx<T>(fn: (tx: CustomerDbTx) => Promise<T>): Promise<T> {
    return this.db.transaction(fn);
  }

  async getProfile(userId: string): Promise<CustomerProfileDto | null> {
    const [row] = await this.db
      .select({
        userId: users.id,
        email: users.email,
        phone: users.phone,
        fullName: userProfiles.fullName,
        preferredLanguage: userProfiles.preferredLanguage,
        updatedAt: userProfiles.updatedAt,
      })
      .from(users)
      .innerJoin(userProfiles, eq(users.id, userProfiles.userId))
      .where(eq(users.id, userId))
      .limit(1);

    if (!row) return null;
    return {
      userId: row.userId,
      email: row.email,
      phone: row.phone,
      fullName: row.fullName,
      preferredLanguage: row.preferredLanguage,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async updateProfile(
    userId: string,
    input: UpdateCustomerProfileRequest,
  ): Promise<CustomerProfileDto | null> {
    await this.db
      .update(userProfiles)
      .set({
        fullName: input.fullName,
        preferredLanguage: input.preferredLanguage,
        updatedAt: new Date(),
      })
      .where(eq(userProfiles.userId, userId));

    return this.getProfile(userId);
  }

  async listAddresses(userId: string): Promise<UserAddressDto[]> {
    const rows = await this.db
      .select()
      .from(userAddresses)
      .where(eq(userAddresses.userId, userId))
      .orderBy(desc(userAddresses.isDefault), desc(userAddresses.createdAt));

    return rows.map(toAddressDto);
  }

  async findOwnedAddress(userId: string, addressId: string): Promise<UserAddressDto | null> {
    const [row] = await this.db
      .select()
      .from(userAddresses)
      .where(and(eq(userAddresses.id, addressId), eq(userAddresses.userId, userId)))
      .limit(1);

    return row ? toAddressDto(row) : null;
  }

  async createAddress(
    tx: CustomerDbTx,
    userId: string,
    input: CreateAddressRequest,
  ): Promise<UserAddressDto> {
    const existing = await tx
      .select({ id: userAddresses.id })
      .from(userAddresses)
      .where(eq(userAddresses.userId, userId))
      .limit(1);

    const makeDefault = input.isDefault || existing.length === 0;
    if (makeDefault) {
      await tx
        .update(userAddresses)
        .set({ isDefault: false, updatedAt: new Date() })
        .where(eq(userAddresses.userId, userId));
    }

    const [created] = await tx
      .insert(userAddresses)
      .values({
        userId,
        label: input.label,
        streetLine1: input.streetLine1,
        landmark: input.landmark ?? null,
        city: input.city,
        state: input.state,
        pincode: input.pincode,
        isDefault: makeDefault,
      })
      .returning();

    if (!created) {
      throw new Error('Failed to create customer address');
    }
    return toAddressDto(created);
  }

  async updateAddress(
    tx: CustomerDbTx,
    userId: string,
    addressId: string,
    input: UpdateAddressRequest,
  ): Promise<UserAddressDto | null> {
    if (input.isDefault === true) {
      await tx
        .update(userAddresses)
        .set({ isDefault: false, updatedAt: new Date() })
        .where(eq(userAddresses.userId, userId));
    }

    const [updated] = await tx
      .update(userAddresses)
      .set({
        ...(input.label !== undefined ? { label: input.label } : {}),
        ...(input.streetLine1 !== undefined ? { streetLine1: input.streetLine1 } : {}),
        ...(input.landmark !== undefined ? { landmark: input.landmark } : {}),
        ...(input.city !== undefined ? { city: input.city } : {}),
        ...(input.state !== undefined ? { state: input.state } : {}),
        ...(input.pincode !== undefined ? { pincode: input.pincode } : {}),
        ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(userAddresses.id, addressId), eq(userAddresses.userId, userId)))
      .returning();

    return updated ? toAddressDto(updated) : null;
  }

  async deleteAddress(userId: string, addressId: string): Promise<boolean> {
    const [deleted] = await this.db
      .delete(userAddresses)
      .where(and(eq(userAddresses.id, addressId), eq(userAddresses.userId, userId)))
      .returning({ id: userAddresses.id });

    return Boolean(deleted);
  }
}
