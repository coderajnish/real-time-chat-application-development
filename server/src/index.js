import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectToDatabase, dbState, diagnoseMongoError, getMongoTarget } from './config/db.js';
import { initializeSocket } from './sockets/chatSocket.js';

/**
 * Debug helper: prints the exact MongoDB URI the server builds
 * (password masked) and exits. Usage: node src/index.js --print-uri
 */
function printMongoUriAndExit() {
  if (!env.mongoUri) {
    console.log('MONGO_URI is not set — the server uses in-memory storage.');
    process.exit(0);
  }
  const masked = env.mongoUri.replace(/\/\/[^@/]+@/, '//***:***@');
  console.log(`Configured MONGO_URI (password masked): ${masked}`);
  const target = getMongoTarget();
  if (target) {
    console.log(`Target: ${target.host}/${target.database}`);
  }
  process.exit(0);
}

/**
 * Application entry point.
 * 1. Build the Express app.
 * 2. Create the raw HTTP server (required by Socket.io).
 * 3. Attach Socket.io to the same HTTP server (single port, no CORS pain).
 * 4. Connect MongoDB (falls back to in-memory storage).
 * 5. Start listening and print a startup banner so local developers
 *    get immediate feedback (the only console output in the codebase).
 */
async function startServer() {
  if (process.argv.includes('--print-uri')) {
    printMongoUriAndExit();
  }

  const app = createApp();
  const httpServer = http.createServer(app);

  initializeSocket(httpServer);

  await connectToDatabase();

  httpServer.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error('');
      console.error(`Port ${env.port} is already in use.`);
      console.error('Another ChatApp server may already be running in another window.');
      console.error('Stop it (Ctrl+C there), or change PORT in server/.env, then run npm run dev again.');
      console.error('');
      process.exit(1);
    }
    console.error('Server error:', error);
    process.exit(1);
  });

  // Last-resort safety net: a single malformed packet (or a rejected
  // promise in any handler) must never take the whole chat server down.
  // The root causes are fixed in the handlers themselves; this guard
  // simply prevents a total outage if something slips through.
  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled promise rejection (server keeps running):', reason);
  });

  // Watch the .env file and warn when it changes — `node --watch` does
  // NOT watch .env files, so URI edits used to "do nothing". The server
  // cannot restart itself reliably in watch mode (a self-exit is not
  // restarted), so instruct the user to restart manually instead.
  const envFilePath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env');
  if (fs.existsSync(envFilePath)) {
    fs.watch(envFilePath, () => {
      console.error('');
      console.error('[env] .env file changed — restart the server to apply it:');
      console.error('      press Ctrl+C, then run `npm run dev` again.');
      console.error('');
    });
  }

  httpServer.listen(env.port, () => {
    const storageLabel = dbState.mongoConnected ? 'MongoDB' : 'in-memory';
    const mongoTarget = getMongoTarget();
    console.log('');
    console.log('--------------------------------------------------');
    console.log('  ChatApp server is running');
    console.log(`  REST + Socket.io : http://localhost:${env.port}`);
    if (mongoTarget) {
      console.log(`  MongoDB target   : ${mongoTarget.host}/${mongoTarget.database}`);
    }
    console.log(`  Storage          : ${storageLabel}`);
    if (!dbState.mongoConnected && dbState.reason) {
      console.log(`                     (${dbState.reason})`);
      if (dbState.lastError) {
        console.log(`  MongoDB error    : ${dbState.lastError}`);
        const hint = diagnoseMongoError(dbState.lastError);
        if (hint) {
          console.log(`  Suggestion       : ${hint}`);
        }
      }
    }
    console.log(`  CORS origins     : ${env.clientUrl}`);
    console.log('--------------------------------------------------');
    console.log('  Next step: open http://localhost:5173 in your');
    console.log('  browser (run `cd client && npm run dev` first).');
    console.log('  Health check    : http://localhost:5000/api/health');
    console.log('--------------------------------------------------');
    console.log('');
  });
}

startServer().catch((error) => {
  console.error('Failed to start the ChatApp server:', error);
  process.exit(1);
});
