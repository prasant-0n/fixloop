import { and, eq, inArray } from 'drizzle-orm';
import type { NotificationCategory } from '@fixloop/contracts';
import type { Logger } from '@fixloop/logger';
import type { Database } from '../../shared/db/client.js';
import {
  bookings,
  notificationDeliveries,
  notificationPreferences,
  notifications,
  processedEvents,
  quotations,
  repairRequests,
  technicianProfiles,
  users,
} from '../../shared/db/schema/index.js';
import type { EmailPort } from '../../shared/notifications/email.port.js';
import type { OutboxRelayPayload } from './outbox-relay.js';

interface RenderedNotification {
  recipientUserIds: string[];
  category: NotificationCategory;
  title: string;
  body: string;
  actionPath: string | null;
}

export class OutboxConsumerService {
  constructor(
    private readonly db: Database,
    private readonly emailPort: EmailPort,
    private readonly logger: Logger,
  ) {}

  private async resolveNotification(
    event: OutboxRelayPayload,
  ): Promise<RenderedNotification | null> {
    const p = event.payload;

    if (event.eventName === 'RepairRequestSubmitted') {
      const techIds = Array.isArray(p['offeredTechnicianIds'])
        ? p['offeredTechnicianIds'].filter((id): id is string => typeof id === 'string')
        : [];
      if (techIds.length === 0) return null;
      const techRows = await this.db
        .select({ userId: technicianProfiles.userId })
        .from(technicianProfiles)
        .where(inArray(technicianProfiles.id, techIds));
      return {
        recipientUserIds: techRows.map((t) => t.userId),
        category: 'QUOTATIONS',
        title: 'New masked repair opportunity matched',
        body: 'A PIN-matched repair request is ready in your opportunity inbox.',
        actionPath: '/technician/opportunities',
      };
    }

    if (
      event.eventName === 'QuotationSubmitted' ||
      event.eventName === 'QuotationRevisionRequested'
    ) {
      const reqId = typeof p['repairRequestId'] === 'string' ? p['repairRequestId'] : null;
      if (!reqId) return null;
      const [req] = await this.db
        .select({ customerId: repairRequests.customerId, code: repairRequests.code })
        .from(repairRequests)
        .where(eq(repairRequests.id, reqId))
        .limit(1);
      if (!req) return null;
      return {
        recipientUserIds: [req.customerId],
        category: 'QUOTATIONS',
        title:
          event.eventName === 'QuotationSubmitted'
            ? `New quotation received for ${req.code}`
            : `Revision requested for ${req.code}`,
        body:
          event.eventName === 'QuotationSubmitted'
            ? `Review the itemized INR quote and warranty terms on request ${req.code}.`
            : `Revision requested with customer notes.`,
        actionPath: `/customer/requests/${reqId}`,
      };
    }

    if (event.eventName === 'QuotationAccepted') {
      const techId = typeof p['technicianId'] === 'string' ? p['technicianId'] : null;
      if (!techId) return null;
      const [tech] = await this.db
        .select({ userId: technicianProfiles.userId })
        .from(technicianProfiles)
        .where(eq(technicianProfiles.id, techId))
        .limit(1);
      if (!tech) return null;
      return {
        recipientUserIds: [tech.userId],
        category: 'QUOTATIONS',
        title: 'Quotation accepted by customer',
        body: 'Your quotation snapshot has been locked and converted to an active booking.',
        actionPath: '/technician/jobs',
      };
    }

    if (
      event.eventName === 'BookingCreated' ||
      event.eventName === 'BookingConfirmed' ||
      event.eventName === 'BookingRescheduled' ||
      event.eventName === 'BookingCancelled' ||
      event.eventName === 'JobStarted' ||
      event.eventName === 'JobCompletionSubmitted' ||
      event.eventName === 'JobCompleted'
    ) {
      const bookingId = typeof p['bookingId'] === 'string' ? p['bookingId'] : event.aggregateId;
      const [bkg] = await this.db
        .select({
          customerId: bookings.customerId,
          assignedTechnicianId: bookings.assignedTechnicianId,
          code: bookings.code,
        })
        .from(bookings)
        .where(eq(bookings.id, bookingId))
        .limit(1);
      if (!bkg) return null;

      const recipients = new Set<string>([bkg.customerId]);
      if (bkg.assignedTechnicianId) {
        const [tech] = await this.db
          .select({ userId: technicianProfiles.userId })
          .from(technicianProfiles)
          .where(eq(technicianProfiles.id, bkg.assignedTechnicianId))
          .limit(1);
        if (tech) recipients.add(tech.userId);
      }

      if (event.actorId) {
        // Still notify counterparty; also allow single-actor test notifications cleanly if 1 recipient
        if (recipients.size > 1) {
          recipients.delete(event.actorId);
        }
      }

      return {
        recipientUserIds: Array.from(recipients),
        category: 'BOOKINGS',
        title: `Booking ${bkg.code}: ${event.eventName.replace(/([A-Z])/g, ' $1').trim()}`,
        body: `Lifecycle status updated for booking ${bkg.code}.`,
        actionPath: `/customer/bookings/${bookingId}`,
      };
    }

    if (event.eventName === 'ChangeOrderProposed' || event.eventName === 'ChangeOrderResponded') {
      const qId = typeof p['quotationId'] === 'string' ? p['quotationId'] : null;
      const reqId = typeof p['repairRequestId'] === 'string' ? p['repairRequestId'] : null;
      if (!qId) return null;
      const [q] = await this.db
        .select({
          technicianId: quotations.technicianId,
          createdByUserId: quotations.createdByUserId,
        })
        .from(quotations)
        .where(eq(quotations.id, qId))
        .limit(1);
      if (!q) return null;
      if (event.eventName === 'ChangeOrderProposed' && reqId) {
        const [req] = await this.db
          .select({ customerId: repairRequests.customerId })
          .from(repairRequests)
          .where(eq(repairRequests.id, reqId))
          .limit(1);
        if (!req) return null;
        return {
          recipientUserIds: [req.customerId],
          category: 'QUOTATIONS',
          title: 'Additional work change order proposed',
          body: 'Review and explicitly approve or decline additional charges.',
          actionPath: `/customer/requests/${reqId}`,
        };
      }
      return {
        recipientUserIds: [q.createdByUserId],
        category: 'QUOTATIONS',
        title: 'Customer responded to change order',
        body: 'Change order authorization decision recorded.',
        actionPath: '/technician/jobs',
      };
    }

    if (event.eventName === 'DisputeOpened' || event.eventName === 'DisputeResolved') {
      const bookingId = typeof p['bookingId'] === 'string' ? p['bookingId'] : null;
      const disputeCode = typeof p['disputeCode'] === 'string' ? p['disputeCode'] : 'Dispute';
      if (!bookingId) return null;

      const [bkg] = await this.db
        .select({
          customerId: bookings.customerId,
          assignedTechnicianId: bookings.assignedTechnicianId,
        })
        .from(bookings)
        .where(eq(bookings.id, bookingId))
        .limit(1);
      if (!bkg) return null;

      const recipients = new Set<string>([bkg.customerId]);
      if (bkg.assignedTechnicianId) {
        const [tech] = await this.db
          .select({ userId: technicianProfiles.userId })
          .from(technicianProfiles)
          .where(eq(technicianProfiles.id, bkg.assignedTechnicianId))
          .limit(1);
        if (tech) recipients.add(tech.userId);
      }

      return {
        recipientUserIds: Array.from(recipients),
        category: 'DISPUTES',
        title:
          event.eventName === 'DisputeOpened'
            ? `Dispute ${disputeCode} opened`
            : `Dispute ${disputeCode} updated to ${String(p['status'] ?? 'RESOLVED')}`,
        body:
          event.eventName === 'DisputeOpened'
            ? 'An independent dispute case has been opened on this booking.'
            : 'Moderation staff recorded a formal resolution on your dispute.',
        actionPath: `/customer/bookings/${bookingId}`,
      };
    }

    if (event.eventName === 'SupportTicketUpdated') {
      const requesterId = typeof p['requesterUserId'] === 'string' ? p['requesterUserId'] : null;
      const ticketCode = typeof p['ticketCode'] === 'string' ? p['ticketCode'] : 'Ticket';
      if (!requesterId) return null;
      return {
        recipientUserIds: [requesterId],
        category: 'SUPPORT',
        title: `Support ticket ${ticketCode}: ${String(p['status'] ?? 'UPDATED')}`,
        body: 'There is an update on your FixLoop support request.',
        actionPath: '/customer/support',
      };
    }

    if (event.eventName === 'ReviewSubmitted') {
      const techId = typeof p['technicianId'] === 'string' ? p['technicianId'] : null;
      if (!techId) return null;
      const [tech] = await this.db
        .select({ userId: technicianProfiles.userId, code: technicianProfiles.code })
        .from(technicianProfiles)
        .where(eq(technicianProfiles.id, techId))
        .limit(1);
      if (!tech) return null;
      return {
        recipientUserIds: [tech.userId],
        category: 'BOOKINGS',
        title: 'New customer review received',
        body: `A customer left a ${String(p['rating'] ?? 5)}-star rating on completed booking.`,
        actionPath: `/technicians/${tech.code}`,
      };
    }

    if (event.eventName === 'ReviewModerated') {
      const customerId = typeof p['customerId'] === 'string' ? p['customerId'] : null;
      if (!customerId) return null;
      return {
        recipientUserIds: [customerId],
        category: 'SYSTEM',
        title: 'Review moderation decision recorded',
        body: `Review visibility status is now ${String(p['moderationStatus'] ?? 'UPDATED')}.`,
        actionPath: null,
      };
    }

    if (event.eventName === 'AccountDeletionRequested' && event.actorId) {
      return {
        recipientUserIds: [event.actorId],
        category: 'SYSTEM',
        title: 'Account deletion scheduled',
        body: 'Your account sessions have been revoked and anonymization has been queued.',
        actionPath: null,
      };
    }

    return null;
  }

  async processEvent(
    event: OutboxRelayPayload,
    consumerName = 'notifications-worker',
  ): Promise<{ processed: boolean; notificationsCreated: number }> {
    const rendered = await this.resolveNotification(event);

    const insertedEvent = await this.db
      .insert(processedEvents)
      .values({
        eventId: event.eventId,
        consumerName,
      })
      .onConflictDoNothing({
        target: [processedEvents.eventId, processedEvents.consumerName],
      })
      .returning({ eventId: processedEvents.eventId });

    if (insertedEvent.length === 0) {
      return { processed: false, notificationsCreated: 0 };
    }

    if (!rendered || rendered.recipientUserIds.length === 0) {
      return { processed: true, notificationsCreated: 0 };
    }

    const recipients = Array.from(new Set(rendered.recipientUserIds));
    const [prefRows, userRows] = await Promise.all([
      this.db
        .select()
        .from(notificationPreferences)
        .where(inArray(notificationPreferences.userId, recipients)),
      this.db
        .select({ id: users.id, email: users.email, accountStatus: users.accountStatus })
        .from(users)
        .where(inArray(users.id, recipients)),
    ]);

    const prefMap = new Map(prefRows.map((p) => [p.userId, p]));
    const userMap = new Map(userRows.map((u) => [u.id, u]));

    let createdCount = 0;

    for (const recipientId of recipients) {
      const user = userMap.get(recipientId);
      if (!user || user.accountStatus === 'ANONYMIZED') continue;

      const pref = prefMap.get(recipientId);
      const inAppEnabled = pref?.inAppEnabled ?? true;
      const emailEnabled = pref?.emailEnabled ?? true;

      let notificationId: string | null = null;

      if (inAppEnabled) {
        const [notif] = await this.db
          .insert(notifications)
          .values({
            userId: recipientId,
            eventId: event.eventId,
            eventName: event.eventName,
            category: rendered.category,
            title: rendered.title,
            body: rendered.body,
            actionPath: rendered.actionPath,
            metadata: event.payload,
          })
          .onConflictDoNothing({
            target: [notifications.userId, notifications.eventId],
          })
          .returning({ id: notifications.id });

        if (notif) {
          notificationId = notif.id;
          createdCount += 1;

          await this.db
            .insert(notificationDeliveries)
            .values({
              notificationId: notif.id,
              eventId: event.eventId,
              recipientUserId: recipientId,
              channel: 'IN_APP',
              status: 'SENT',
              attemptCount: 1,
              deliveredAt: new Date(),
            })
            .onConflictDoNothing();
        }
      }

      if (emailEnabled && user.email) {
        const [existingDelivery] = await this.db
          .select({ id: notificationDeliveries.id })
          .from(notificationDeliveries)
          .where(
            and(
              eq(notificationDeliveries.eventId, event.eventId),
              eq(notificationDeliveries.channel, 'EMAIL'),
              eq(notificationDeliveries.recipientUserId, recipientId),
            ),
          )
          .limit(1);

        if (!existingDelivery) {
          try {
            await this.emailPort.send({
              to: user.email,
              subject: `[FixLoop] ${rendered.title}`,
              text: `${rendered.body}\n\nEvent: ${event.eventName}`,
            });
            await this.db
              .insert(notificationDeliveries)
              .values({
                notificationId,
                eventId: event.eventId,
                recipientUserId: recipientId,
                channel: 'EMAIL',
                status: 'SENT',
                attemptCount: 1,
                deliveredAt: new Date(),
              })
              .onConflictDoNothing();
          } catch (err) {
            this.logger.warn(
              { err, recipientId, eventId: event.eventId },
              'Email notification failed',
            );
            await this.db
              .insert(notificationDeliveries)
              .values({
                notificationId,
                eventId: event.eventId,
                recipientUserId: recipientId,
                channel: 'EMAIL',
                status: 'FAILED',
                attemptCount: 1,
                lastError: err instanceof Error ? err.message : 'Email delivery error',
              })
              .onConflictDoNothing();
          }
        }
      }
    }

    return { processed: true, notificationsCreated: createdCount };
  }
}
