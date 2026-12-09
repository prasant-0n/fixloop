import type { BookingDto } from '@fixloop/contracts';
import type { BookingsDbTx, BookingsRepository } from './bookings.repository.js';

export class BookingsFacade {
  constructor(private readonly repo: BookingsRepository) {}

  async createBookingFromAcceptedQuoteTx(
    tx: BookingsDbTx,
    params: {
      customerId: string;
      repairRequestId: string;
      quotationId: string;
      serviceId: string;
      addressId: string | null;
      organizationId: string | null;
      technicianId: string | null;
      quotedTotalInr: string;
      scheduledDateIst: string;
      scheduledStartLocal: string;
      scheduledEndLocal: string;
      scheduledStartAt: Date;
      scheduledEndAt: Date;
      pincodeSnapshot: string;
      citySnapshot: string;
      streetLineSnapshot: string;
      requestId: string;
    },
  ): Promise<string> {
    return this.repo.createBookingFromQuoteTx(tx, params);
  }

  async getBookingSummary(bookingId: string): Promise<BookingDto | null> {
    return this.repo.runInTx((tx) =>
      this.repo.loadBookingDto(tx, bookingId, { isCustomerOrAdmin: true }),
    );
  }
}
