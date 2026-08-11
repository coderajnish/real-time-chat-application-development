import axios from 'axios';
import { API_URL } from '../socket/socket.js';

/**
 * REST API client.
 * Used for fetching chat history (and anything that does not need
 * real-time delivery). Real-time messaging goes through Socket.io.
 */
const apiClient = axios.create({
  baseURL: API_URL,
  timeout: 8000,
  headers: { 'Content-Type': 'application/json' },
});

function normalizeError(error) {
  if (error.response) {
    return new Error(error.response.data?.error || `Request failed (${error.response.status}).`);
  }
  if (error.code === 'ECONNABORTED') {
    return new Error('The server took too long to respond.');
  }
  return new Error('Cannot reach the server. Is the backend running?');
}

export const messageService = {
  /**
   * GET /api/messages?limit=100 → Message[]
   */
  async getHistory(limit = 100) {
    try {
      const response = await apiClient.get('/api/messages', { params: { limit } });
      return response.data.data;
    } catch (error) {
      throw normalizeError(error);
    }
  },

  /**
   * POST /api/messages → Message
   * REST path for sending a message. The chat UI sends over Socket.io
   * for lower latency; this endpoint is kept for API consumers and also
   * broadcasts to all clients via the socket layer.
   */
  async sendMessage({ username, text }) {
    try {
      const response = await apiClient.post('/api/messages', { username, text });
      return response.data.data;
    } catch (error) {
      throw normalizeError(error);
    }
  },

  /**
   * DELETE /api/messages/:id → unsend a message (own messages only).
   */
  async deleteMessage(messageId, username) {
    try {
      const response = await apiClient.delete(`/api/messages/${messageId}`, {
        data: { username },
      });
      return response.data.data;
    } catch (error) {
      throw normalizeError(error);
    }
  },

  /**
   * DELETE /api/messages → clear the entire chat history.
   */
  async clearAllMessages() {
    try {
      const response = await apiClient.delete('/api/messages');
      return response.data.data;
    } catch (error) {
      throw normalizeError(error);
    }
  },

  /**
   * GET /api/health → server status (storage backend, connected clients).
   */
  async getHealth() {
    try {
      const response = await apiClient.get('/api/health');
      return response.data.data;
    } catch (error) {
      throw normalizeError(error);
    }
  },
};
