import dns from 'node:dns';
import mongoose from 'mongoose';
import { env } from './env.js';

const DEFAULT_DB_NAME = 'chat-app';

/**
 * Tracks which storage backend is active.
 * Exposed via GET /api/health so clients can surface it in the UI.
 */
export const dbState = {
  mongoConnected: false,
  reason: '',
  lastError: '',
};

/**
 * Builds a MongoDB connection string with a RAW (unencoded) password.
 *
 * Hand-encoding passwords (e.g. "@" → "%40") is error-prone, so the
 * .env file lets users paste the raw password inside quotes. This
 * function parses the URI with the URL parser (which handles any
 * password correctly), then rebuilds it with the fully-encoded
 * credentials — so "MyP@ssw0rd!" works exactly as typed.
 */
function parseMongoUri(uri) {
  const url = new URL(uri);

  if (!url.pathname || url.pathname === '/') {
    url.pathname = `/${DEFAULT_DB_NAME}`;
  }

  // Username/password may contain special characters in the .env file.
  // Rebuild the authority with proper percent-encoding of the userinfo.
  const userinfo = url.username
    ? `${encodeURIComponent(url.username)}:${encodeURIComponent(url.password)}@`
    : '';
  const pathAndQuery = `${url.pathname}${url.search}`;
  const rebuilt = `mongodb+srv://${userinfo}${url.host}${pathAndQuery}`;

  return rebuilt;
}

/**
 * MongoDB Atlas URIs often omit the database name
 * (e.g. mongodb+srv://user:pass@cluster.mongodb.net/?retryWrites=true).
 * If there is no database path, use "chat-app" so data lands in a
 * predictable collection instead of the default "test" database.
 * Tolerates raw (unencoded) passwords in the URI.
 */
function normalizeMongoUri(uri) {
  if (!uri) return '';
  try {
    return parseMongoUri(uri);
  } catch {
    // Unparsable — return the raw value and let Mongoose report the
    // real error instead of masking it.
    return uri;
  }
}

/**
 * Human-readable MongoDB target for the startup banner.
 * Credentials are never included — only host + database name.
 */
export function getMongoTarget() {
  if (!env.mongoUri) return null;
  const normalized = normalizeMongoUri(env.mongoUri);
  try {
    const url = new URL(normalized);
    return {
      host: url.host,
      database: (url.pathname || '').replace(/^\//, '') || DEFAULT_DB_NAME,
    };
  } catch {
    return { host: 'mongodb (unparsable URI)', database: DEFAULT_DB_NAME };
  }
}

/**
 * Maps common MongoDB error messages to actionable fixes so users
 * (and the startup banner) can resolve connection problems quickly.
 */
export function diagnoseMongoError(message = '') {
  const text = message.toLowerCase();
  if (text.includes('authentication failed') || text.includes('bad auth')) {
    return 'Wrong username/password — check MONGO_URI and URL-encode special characters in the password (@ : / # ? %).';
  }
  if (text.includes('enotfound') || text.includes('getaddrinfo')) {
    return 'Cluster hostname not found — double-check the cluster name in MONGO_URI.';
  }
  if (text.includes('could not connect to any servers') || text.includes('server selection')) {
    return 'Atlas unreachable — in Atlas: Network Access → allow 0.0.0.0/0, and make sure the cluster is not paused.';
  }
  if (text.includes('econnrefused') || text.includes('querySrv')) {
    return 'DNS/SRV lookup was refused — on Windows this is usually the IPv6 link-local DNS server (fe80::1) blocking Node\'s resolver. The server retried with public DNS (1.1.1.1/8.8.8.8) automatically; if it still fails, change your adapter DNS to 8.8.8.8/1.1.1.1, check Atlas Network Access (0.0.0.0/0), or try another network/VPN.';
  }
  if (text.includes('invalid scheme') || text.includes('uri') || text.includes('parse')) {
    return 'The connection string could not be parsed — check the MONGO_URI format.';
  }
  if (text.includes('timed out') || text.includes('timeout')) {
    return 'Connection timed out — check your internet and Atlas Network Access.';
  }
  return '';
}

// Remembers the last reported error so the initial failure (emitted both
// as a connection 'error' event AND as a connect() rejection) is only
// logged once.
let lastLoggedError = '';

// Set once we have switched to public DNS — prevents infinite retries.
let dnsFallbackTried = false;

/**
 * True when the failure happened during DNS resolution (the SRV query
 * itself), as opposed to authentication or connectivity to the cluster.
 */
function isDnsFailure(error) {
  const text = String(error?.message || '').toLowerCase();
  return (
    text.includes('querysrv') ||
    text.includes('econnrefused') ||
    text.includes('enotfound') ||
    text.includes('getaddrinfo') ||
    text.includes('dns')
  );
}

async function tryConnect() {
  await mongoose.connect(normalizeMongoUri(env.mongoUri), {
    serverSelectionTimeoutMS: 5000,
    // IPv6-first DNS can cause "querySrv ECONNREFUSED" on some Windows
    // networks even when IPv4 would work — prefer IPv4 for reliability.
    family: 4,
  });
  dbState.mongoConnected = true;
  dbState.reason = '';
}

function reportMongoFailure(label, error) {
  const message = error?.message || String(error);
  dbState.mongoConnected = false;
  dbState.reason = `${label} — falling back to in-memory storage.`;
  dbState.lastError = message;
  if (message !== lastLoggedError) {
    lastLoggedError = message;
    // The real error MUST be visible: users can only fix the URI if
    // they can see why the connection failed.
    console.error(`[db] ${label}: ${message}`);
  }
}

/**
 * Connects to MongoDB when MONGO_URI is configured.
 * Falls back gracefully to the in-memory store when MongoDB is
 * unavailable — the application never fails to boot.
 */
export async function connectToDatabase() {
  if (!env.mongoUri) {
    dbState.mongoConnected = false;
    dbState.lastError = '';
    dbState.reason = 'MONGO_URI is not set — using in-memory storage.';
    return;
  }

  // Fail fast when the connection is down so the in-memory fallback in
  // messageService kicks in immediately instead of after Mongoose's
  // default ~10s command buffering.
  mongoose.set('bufferCommands', false);

  // If MongoDB drops mid-session, an unhandled 'error' event would crash
  // the whole process. Listen and fall back to in-memory storage instead.
  mongoose.connection.on('error', (error) => {
    reportMongoFailure('MongoDB connection error', error);
  });
  mongoose.connection.on('disconnected', () => {
    dbState.mongoConnected = false;
    dbState.reason = 'MongoDB disconnected — falling back to in-memory storage.';
  });
  // When MongoDB comes back (driver auto-reconnects), resume using it —
  // otherwise the server would stay on in-memory storage forever.
  mongoose.connection.on('connected', () => {
    dbState.mongoConnected = true;
    dbState.reason = '';
  });

  try {
    await tryConnect();
  } catch (error) {
    // "querySrv ECONNREFUSED" on Windows is typically the built-in DNS
    // resolver failing against an IPv6 link-local DNS server (e.g. a
    // router at fe80::1) — the SRV query never reaches Atlas. Retry once
    // with public IPv4 DNS servers, which resolves this class of failure.
    if (isDnsFailure(error) && !dnsFallbackTried) {
      dnsFallbackTried = true;
      try {
        dns.setServers(['1.1.1.1', '8.8.8.8']);
        console.error(
          '[db] DNS lookup failed — retrying connection using public DNS servers (1.1.1.1, 8.8.8.8).'
        );
        await tryConnect();
      } catch (retryError) {
        reportMongoFailure('MongoDB connection failed', retryError);
      }
    } else {
      reportMongoFailure('MongoDB connection failed', error);
    }
  }
}
