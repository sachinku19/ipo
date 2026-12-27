export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export const HttpErrors = {
  badRequest: (message: string, details?: unknown) => new AppError(400, 'BAD_REQUEST', message, details),
  unauthorized: (message = 'Authentication required.') => new AppError(401, 'UNAUTHORIZED', message),
  forbidden: (message = 'Forbidden.') => new AppError(403, 'FORBIDDEN', message),
  notFound: (message = 'Resource not found.') => new AppError(404, 'NOT_FOUND', message),
  conflict: (message = 'Resource conflict.') => new AppError(409, 'CONFLICT', message),
  unavailable: (message: string) => new AppError(503, 'SERVICE_UNAVAILABLE', message),
};
