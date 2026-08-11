import { Server } from 'socket.io';
import { corsOriginResolver } from '../config/cors.js';
import { messageService, validateText, validateUsername } from '../services/messageService.js';

/**
 * ── Socket.io layer ────────────────────────────────────────────────────
 * - ioInstance is created once against the HTTP server (real-time hub).
 * - userSockets maps each username to the set of connected socket ids,
 *   which supports multiple tabs per user and presence tracking.
 *
 * Event protocol:
 *   client → server : user:join | message:send (ack) | typing:start
 *                     typing:stop | message:read | message:read:batch
 *   server → client : message:new | user:online | user:offline
 *                     user:list | typing:start | typing:stop
 *                     message:read:update | clients:count
 */

let ioInstance = null;
const userSockets = new Map();

// Deterministic client counter (socket connections = open tabs).
// Broadcast to all clients whenever it changes so every tab shows a
// LIVE count instead of a stale snapshot from the last health fetch.
let connectedClientCount = 0;

export function initializeSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: corsOriginResolver,
    },
  });

  ioInstance.on('connection', (socket) => {
    connectedClientCount += 1;
    ioInstance.emit('clients:count', { count: connectedClientCount });
    registerSocketHandlers(socket);
  });
  return ioInstance;
}

export function getIO() {
  return ioInstance;
}

export function getConnectedClientCount() {
  return connectedClientCount;
}

function registerSocketHandlers(socket) {
  socket.on('user:join', (payload, ack) => {
    try {
      const username = validateUsername(payload?.username);

      // If this socket previously joined under another name, leave that
      // presence entry first — otherwise the old username stays "online"
      // forever (its only socket moved on to a new identity).
      const previousUsername = socket.data.username;
      if (previousUsername && previousUsername !== username) {
        const previousSockets = userSockets.get(previousUsername);
        if (previousSockets) {
          previousSockets.delete(socket.id);
          if (previousSockets.size === 0) {
            userSockets.delete(previousUsername);
            ioInstance.emit('user:offline', { username: previousUsername });
          }
        }
      }

      socket.data.username = username;

      if (!userSockets.has(username)) {
        userSockets.set(username, new Set());
      }
      const socketsForUser = userSockets.get(username);
      const isFirstConnection = socketsForUser.size === 0;
      socketsForUser.add(socket.id);

      if (isFirstConnection) {
        ioInstance.emit('user:online', { username });
      }
      socket.emit('user:list', { users: Array.from(userSockets.keys()) });

      if (typeof ack === 'function') ack({ ok: true });
    } catch (error) {
      if (typeof ack === 'function') ack({ ok: false, error: error.message });
    }
  });

  socket.on('message:send', async (payload, ack) => {
    try {
      const username = socket.data.username;
      if (!username) {
        throw new Error('Join the chat before sending messages.');
      }
      const text = validateText(payload?.text);
      const message = await messageService.createMessage({ username, text });
      ioInstance.emit('message:new', { message });
      if (typeof ack === 'function') ack({ ok: true, message });
    } catch (error) {
      if (typeof ack === 'function') ack({ ok: false, error: error.message });
    }
  });

  socket.on('typing:start', () => {
    if (socket.data.username) {
      socket.broadcast.emit('typing:start', { username: socket.data.username });
    }
  });

  socket.on('typing:stop', () => {
    if (socket.data.username) {
      socket.broadcast.emit('typing:stop', { username: socket.data.username });
    }
  });

  socket.on('message:read', async (payload) => {
    // NOTE: never destructure the raw payload — a null packet would throw
    // before the try/catch and crash the process with an unhandled rejection.
    const messageId = payload?.messageId;
    const username = socket.data.username;
    if (!username || !messageId) return;
    try {
      const message = await messageService.markMessageRead(messageId, username);
      // Ignore self-reads (e.g. a second tab of the sender) and re-broadcast
      // only when the readBy list actually changed.
      if (message && message.username !== username && !message.readBy.includes(username)) {
        ioInstance.emit('message:read:update', { message });
      }
    } catch {
      // Invalid read receipt — ignore without crashing the connection.
    }
  });

  socket.on('message:read:batch', async (payload) => {
    const messageIds = payload?.messageIds;
    const username = socket.data.username;
    if (!username || !Array.isArray(messageIds) || messageIds.length === 0) return;
    // Cap the batch size so a malicious client cannot spam the loop.
    for (const messageId of messageIds.slice(0, 200)) {
      try {
        const message = await messageService.markMessageRead(messageId, username);
        if (message && message.username !== username && !message.readBy.includes(username)) {
          ioInstance.emit('message:read:update', { message });
        }
      } catch {
        // Invalid id — skip silently.
      }
    }
  });

  socket.on('disconnect', () => {
    // Decrement for EVERY disconnect — including sockets that never
    // joined — so the live counter never drifts upward.
    connectedClientCount = Math.max(0, connectedClientCount - 1);
    ioInstance.emit('clients:count', { count: connectedClientCount });

    const username = socket.data.username;
    if (!username) return;

    const socketsForUser = userSockets.get(username);
    if (!socketsForUser) return;

    socketsForUser.delete(socket.id);
    if (socketsForUser.size === 0) {
      userSockets.delete(username);
      ioInstance.emit('user:offline', { username });
    }
  });
}
