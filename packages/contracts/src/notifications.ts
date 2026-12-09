import { z } from 'zod';
import { createSuccessResponseSchema } from './schemas.js';

export const NotificationCategorySchema = z.enum([
  'BOOKINGS',
  'QUOTATIONS',
  'KYC',
  'DISPUTES',
  'SUPPORT',
  'SYSTEM',
]);
export type NotificationCategory = z.infer<typeof NotificationCategorySchema>;

export const NotificationDtoSchema = z.object({
  id: z.string().uuid(),
  eventId: z.string().uuid().nullable(),
  eventName: z.string(),
  category: NotificationCategorySchema,
  title: z.string(),
  body: z.string(),
  actionPath: z.string().nullable(),
  isRead: z.boolean(),
  readAt: z.string().nullable(),
  createdAt: z.string(),
});
export type NotificationDto = z.infer<typeof NotificationDtoSchema>;

export const NotificationPreferencesDtoSchema = z.object({
  inAppEnabled: z.boolean(),
  emailEnabled: z.boolean(),
  marketingOptIn: z.boolean(),
  updatedAt: z.string(),
});
export type NotificationPreferencesDto = z.infer<typeof NotificationPreferencesDtoSchema>;

export const UpdateNotificationPreferencesRequestSchema = z.object({
  inAppEnabled: z.boolean().optional(),
  emailEnabled: z.boolean().optional(),
  marketingOptIn: z.boolean().optional(),
});
export type UpdateNotificationPreferencesInput = z.infer<
  typeof UpdateNotificationPreferencesRequestSchema
>;

export const DataExportJobDtoSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED']),
  fileId: z.string().uuid().nullable(),
  downloadPath: z.string().nullable(),
  errorMessage: z.string().nullable(),
  requestedAt: z.string(),
  completedAt: z.string().nullable(),
});
export type DataExportJobDto = z.infer<typeof DataExportJobDtoSchema>;

export const RequestAccountDeletionSchema = z.object({
  reason: z.string().trim().min(5).max(300).default('User requested account deletion under DPDPA'),
  confirmText: z.literal('DELETE MY ACCOUNT'),
});
export type RequestAccountDeletionInput = z.infer<typeof RequestAccountDeletionSchema>;

export const AccountDeletionResponseDtoSchema = z.object({
  accountStatus: z.string(),
  sessionsRevoked: z.boolean(),
  anonymizationScheduled: z.boolean(),
});
export type AccountDeletionResponseDto = z.infer<typeof AccountDeletionResponseDtoSchema>;

export const NotificationsListResponseSchema = createSuccessResponseSchema(
  z.object({
    notifications: z.array(NotificationDtoSchema),
    unreadCount: z.number().int().min(0),
    nextCursor: z.string().nullable(),
  }),
);
export const NotificationResponseSchema = createSuccessResponseSchema(NotificationDtoSchema);
export const NotificationPreferencesResponseSchema = createSuccessResponseSchema(
  NotificationPreferencesDtoSchema,
);
export const DataExportJobResponseSchema = createSuccessResponseSchema(DataExportJobDtoSchema);
export const DataExportJobsListResponseSchema = createSuccessResponseSchema(
  z.object({ jobs: z.array(DataExportJobDtoSchema) }),
);
export const AccountDeletionResponseSchema = createSuccessResponseSchema(
  AccountDeletionResponseDtoSchema,
);
