import { io } from 'socket.io-client';

/**
 * Single shared Socket.io connection for the whole app.
 * - autoConnect: false → we connect explicitly after the user logs in.
 * - websocket first, polling fallback → works on most networks/proxies.
 * - Reconnection is handled by socket.io internally; the UI reacts to
 *   'connect' / 'disconnect' / 'connect_error' events.
 */
export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export const socket = io(API_URL, {
  autoConnect: false,
  transports: ['websocket', 'polling'],
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1200,
  reconnectionDelayMax: 5000,
  timeout: 10000,
});
