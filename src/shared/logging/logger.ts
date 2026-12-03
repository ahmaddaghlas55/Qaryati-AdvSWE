import pino from 'pino';

import { config } from '../../config';
import { getRequestId } from './request-context';

export function serializeHttpRequest(req: { method?: string; url?: string }) {
  return { method: req.method, url: req.url?.split('?', 1)[0], requestId: getRequestId() };
}

export const logger = pino({
  level: config.LOG_LEVEL,
  transport:
    config.NODE_ENV === 'development'
      ? { target: 'pino-pretty', options: { colorize: false } }
      : undefined,
  redact: ['req.headers.authorization', 'password', 'token', 'refreshToken', 'req.headers.cookie'],
  serializers: {
    req: serializeHttpRequest,
  },
});
