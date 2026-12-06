import crypto from 'node:crypto';

export interface OutboxEventInput {
  eventId: string;
  eventName: string;
  eventVersion: number;
  aggregateType: string;
  aggregateId: string;
  actorId: string | null;
  correlationId: string;
  causationId: string | null;
  payload: Record<string, unknown>;
}

export function buildIamOutboxEvent(params: {
  eventName:
    | 'UserRegistered'
    | 'EmailVerificationRequested'
    | 'PasswordResetRequested'
    | 'AccountSecurityAlert';
  aggregateId: string;
  actorId: string | null;
  correlationId: string;
  payload: Record<string, unknown>;
}): OutboxEventInput {
  return {
    eventId: crypto.randomUUID(),
    eventName: params.eventName,
    eventVersion: 1,
    aggregateType: 'User',
    aggregateId: params.aggregateId,
    actorId: params.actorId,
    correlationId: params.correlationId,
    causationId: null,
    payload: params.payload,
  };
}
