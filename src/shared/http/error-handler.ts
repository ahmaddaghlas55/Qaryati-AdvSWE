import type { ErrorRequestHandler } from 'express';

import { AppError, ValidationError } from '../errors/app-error';
import { getRequestId } from '../logging/request-context';
import { logger } from '../logging/logger';

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const requestId = getRequestId() ?? 'unknown';
  // Express adds the raw request body to parser errors, including rejected login requests.
  if (error instanceof SyntaxError && 'type' in error && error.type === 'entity.parse.failed') {
    error = new ValidationError('Request body must contain valid JSON');
  }
  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
        requestId,
        timestamp: new Date().toISOString(),
      },
    });
    return;
  }
  logger.error({ errorType: error instanceof Error ? error.constructor.name : 'Unknown', requestId }, 'Unexpected error');
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
      details: [],
      requestId,
      timestamp: new Date().toISOString(),
    },
  });
};
