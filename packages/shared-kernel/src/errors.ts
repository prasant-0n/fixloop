export class AppError extends Error {
  public readonly code: string;
  public readonly httpStatus: number;
  public readonly details?: unknown;
  public readonly isOperational: boolean;

  constructor(params: {
    code: string;
    message: string;
    httpStatus: number;
    details?: unknown;
    isOperational?: boolean;
  }) {
    super(params.message);
    this.name = new.target.name;
    this.code = params.code;
    this.httpStatus = params.httpStatus;
    this.details = params.details;
    this.isOperational = params.isOperational ?? true;
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Validation failed', details?: unknown) {
    super({ code: 'VALIDATION_ERROR', message, httpStatus: 400, details });
  }
}

export class UnauthorizedError extends AppError {
  constructor(code = 'UNAUTHENTICATED', message = 'Authentication is required') {
    super({ code, message, httpStatus: 401 });
  }
}

export class ForbiddenError extends AppError {
  constructor(code = 'FORBIDDEN_RESOURCE', message = 'You do not have permission for this action') {
    super({ code, message, httpStatus: 403 });
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'The requested resource was not found') {
    super({ code: 'RESOURCE_NOT_FOUND', message, httpStatus: 404 });
  }
}

export class UnprocessableEntityError extends AppError {
  constructor(
    code = 'UNPROCESSABLE_ENTITY',
    message = 'Request cannot be processed',
    details?: unknown,
  ) {
    super({ code, message, httpStatus: 422, details });
  }
}

export class ConflictError extends AppError {
  constructor(code = 'CONFLICT', message = 'Resource state conflict', details?: unknown) {
    super({ code, message, httpStatus: 409, details });
  }
}

export class InvalidStateTransitionError extends ConflictError {
  constructor(entity: string, from: string, to: string) {
    super('INVALID_STATE_TRANSITION', `Cannot transition ${entity} from ${from} to ${to}`, {
      entity,
      from,
      to,
    });
  }
}

export class DependencyUnavailableError extends AppError {
  constructor(message = 'Service dependency temporarily unavailable') {
    super({ code: 'DEPENDENCY_UNAVAILABLE', message, httpStatus: 503 });
  }
}
