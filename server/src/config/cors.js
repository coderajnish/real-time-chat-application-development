import { env } from './env.js';

/**
 * CORS policy — shared by Express (REST) and Socket.io (real-time).
 *
 * CLIENT_URL may contain a comma-separated list of allowed origins:
 *   '*'                    → any origin is allowed (default; great for local
 *                            development and browser previews)
 *   'http://localhost:5173' → only that origin is allowed
 *   'https://a.com,https://b.com' → multiple allowed origins
 *
 * Requests without an Origin header (curl, Node scripts, same-origin)
 * are always allowed.
 */
const configuredOrigins = env.clientUrl
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const allowAllOrigins = configuredOrigins.length === 0 || configuredOrigins.includes('*');

export function resolveOrigin(requestOrigin) {
  if (!requestOrigin) return true;
  if (allowAllOrigins) return true;
  return configuredOrigins.includes(requestOrigin) ? requestOrigin : false;
}

/**
 * Drop-in resolver for both `cors` (Express) and Socket.io:
 * (origin, callback) → callback(null, true | false | origin)
 */
export const corsOriginResolver = (requestOrigin, callback) => {
  callback(null, resolveOrigin(requestOrigin));
};
