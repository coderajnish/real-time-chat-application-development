/**
 * Centralized error handling.
 * - ApiError: operational errors with an explicit HTTP status code.
 * - errorHandler: Express error middleware (registered last).
 * - notFoundHandler: 404 fallback for unknown routes.
 */

export class ApiError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
  }
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(err, req, res, next) {
  const isOperational = err instanceof ApiError;
  // Map framework errors to sensible statuses instead of a blanket 500:
  // - Mongoose validation failures → 400 Bad Request
  // - body-parser "payload too large" → 413
  const statusCode = isOperational
    ? err.statusCode
    : err.name === 'ValidationError'
      ? 400
      : err.statusCode || err.status || 500;

  let message;
  if (isOperational) {
    message = err.message;
  } else if (statusCode === 400) {
    message = `Validation failed: ${err.message}`;
  } else if (statusCode === 413) {
    message = 'Request payload too large.';
  } else {
    message = 'Internal server error.';
  }

  res.status(statusCode).json({ success: false, error: message });
}
