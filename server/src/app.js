import express from 'express';
import cors from 'cors';
import { dbState } from './config/db.js';
import { corsOriginResolver } from './config/cors.js';
import { getConnectedClientCount } from './sockets/chatSocket.js';
import messageRoutes from './routes/messageRoutes.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

/**
 * Builds and configures the Express application.
 * The HTTP server + Socket.io wiring happens in src/index.js.
 */
export function createApp() {
  const app = express();

  app.use(cors({ origin: corsOriginResolver }));
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (req, res) => {
    res.json({
      success: true,
      data: {
        status: 'ok',
        storage: dbState.mongoConnected ? 'mongodb' : 'in-memory',
        storageNote: dbState.mongoConnected ? null : dbState.reason,
        mongoError: dbState.mongoConnected ? null : dbState.lastError,
        connectedClients: getConnectedClientCount(),
        uptimeSeconds: Math.round(process.uptime()),
      },
    });
  });

  app.use('/api/messages', messageRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
